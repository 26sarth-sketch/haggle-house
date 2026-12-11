// POST /api/customer: the player makes an offer (or opens/passes), the customer agent responds.
// Flow: unseal secrets → run Gemini agent (or fallback) → validate → log → reply.
import {
  buyerCeiling, buyerOpening, fallbackDecision, validateDecision,
  type CustomerTruth, type Decision, type HaggleContext, type ItemTruth,
} from "@/lib/game/engine";
import { runCustomerAgent, type ChatLine } from "@/lib/ai/customerAgent";
import { describeError, hasKey, withTimeout } from "@/lib/ai/gemini";
import { seal, unseal } from "@/lib/server/seal";
import { logEvent } from "@/lib/server/log";
import type { HaggleRecord } from "@/lib/ai/rag";
import type { TraceStep } from "@/lib/ai/agent";

// The haggle's progress is also sealed, so the phone can't fake the customer's price.
interface HaggleState {
  customerId: string;
  standing: number;
  round: number;
  done: boolean;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  let customer: CustomerTruth;
  let item: ItemTruth;
  try {
    customer = unseal<CustomerTruth>(String(body.token));
    item = customer.role === "seller" ? customer.item! : unseal<ItemTruth>(String(body.itemToken));
  } catch {
    return Response.json({ error: "Invalid or tampered game data" }, { status: 400 });
  }
  const isSeller = customer.role === "seller";
  const limit = isSeller ? customer.floor! : buyerCeiling(item, customer.generosity!);

  let state: HaggleState;
  try {
    state = body.stateToken ? unseal<HaggleState>(String(body.stateToken)) : { customerId: customer.id, standing: isSeller ? customer.askPrice! : buyerOpening(item, customer.generosity!), round: 0, done: false };
    if (state.customerId !== customer.id) throw new Error("mismatch");
  } catch {
    return Response.json({ error: "Invalid haggle state" }, { status: 400 });
  }

  const mode = String(body.mode || "offer");

  // A buyer walks in and makes an opening bid.
  if (mode === "open") {
    return Response.json({
      standing: state.standing,
      reply: `${customer.persona.name}: "I'd like that ${item.name}. I'll give you ${state.standing} coins."`,
      stateToken: seal(state),
    });
  }

  // The player passes on a seller: reveal whether it was a fake (for scoring).
  if (mode === "pass") {
    await logEvent("ai_decision", { player: body.player, sessionId: body.sessionId, day: body.day, customer: customer.persona.name, mode: "pass", isFake: item.isFake });
    return Response.json({ reveal: { isFake: item.isFake, trueValue: item.trueValue, name: item.name } });
  }

  if (state.done) return Response.json({ error: "This haggle is already over" }, { status: 400 });
  const offer = Math.round(Number(body.offer));
  if (!Number.isFinite(offer) || offer <= 0 || offer > 100000) {
    return Response.json({ error: "Invalid offer" }, { status: 400 });
  }

  const ctx: HaggleContext = {
    role: customer.role, offer, standing: state.standing, round: state.round + 1,
    patience: customer.patience, limit,
  };
  const history: HaggleRecord[] = Array.isArray(body.history) ? body.history.slice(-20) : [];
  const transcript: ChatLine[] = Array.isArray(body.transcript) ? body.transcript.slice(-6) : [];

  const started = Date.now();
  let raw: Decision;
  let source: "gemini" | "fallback" = "fallback";
  let trace: TraceStep[] = [];
  let error: string | null = null;
  let model = "";

  if (hasKey()) {
    try {
      const r = await withTimeout(
        runCustomerAgent({ customer, item, ctx, inspected: Boolean(body.inspected), history, transcript }),
        Number(process.env.AGENT_TIMEOUT_MS) || 9000,
        "Customer agent",
      );
      raw = r.decision;
      trace = r.trace;
      model = r.model;
      source = "gemini";
    } catch (e) {
      error = describeError(e);
      raw = fallbackDecision(ctx, customer.persona.honest);
    }
  } else {
    error = "No API key configured";
    raw = fallbackDecision(ctx, customer.persona.honest);
  }

  // VALIDATOR: every decision is checked against the game rules.
  const { decision, corrected } = validateDecision(ctx, raw);
  const ms = Date.now() - started;

  const newState: HaggleState = {
    customerId: customer.id,
    standing: decision.action === "counter" ? decision.price : state.standing,
    round: ctx.round,
    done: decision.action !== "counter",
  };

  // If the rule check changed the price, make the spoken reply say the corrected price too.
  let reply = decision.reply;
  if (decision.action === "counter" && raw.action === "counter" && raw.price !== decision.price) {
    const variants = [String(raw.price), raw.price.toLocaleString("en-IN"), raw.price.toLocaleString("en-US")];
    for (const v of new Set(variants)) reply = reply.split(v).join(decision.price.toLocaleString("en-IN"));
  }

  // While the haggle is still going, hide the AI's private reasoning (it mentions the
  // secret limit and whether the item is fake). It is revealed once the haggle ends.
  // Demo mode (?demo=1 in the game's URL) shows everything live, for the Loom walkthrough.
  const haggleOver = decision.action !== "counter";
  const showAll = haggleOver || body.demo === true;
  const SAFE_NOTES: Record<string, string> = {
    get_item_truth: "Checked the item's secret facts.",
    get_customer_profile: "Checked my patience and price limit.",
    evaluate_offer: "Weighed up your offer.",
    search_knowledge: "Searched the haggling guide (RAG).",
  };
  const shownTrace = showAll ? trace : trace.map((t) => ({ ...t, args: {}, note: SAFE_NOTES[t.tool] ?? t.note }));

  const response: Record<string, unknown> = {
    action: decision.action,
    price: decision.price,
    reply,
    reasoning: showAll ? decision.reasoning : "",
    hidden: !showAll,
    trace: shownTrace, source, model, ms, corrected: showAll ? corrected : corrected ? "A price was adjusted to stay within the rules." : null, error,
    round: ctx.round,
    stateToken: seal(newState),
  };
  // When the player BUYS an item, the appraiser reveals the truth and it goes on the shelf.
  if (decision.action === "accept" && isSeller) {
    response.reveal = { isFake: item.isFake, trueValue: item.trueValue, name: item.name };
    response.itemToken = seal(item);
  }

  await logEvent("ai_decision", {
    player: body.player, sessionId: body.sessionId, day: body.day,
    customer: customer.persona.name, role: customer.role, item: item.name,
    offer, standing: state.standing, round: ctx.round,
    rawAction: raw.action, rawPrice: raw.price,
    action: decision.action, price: decision.price, corrected,
    source, model, ms, error, tools: trace.map((t) => t.tool),
  });

  return Response.json(response);
}
