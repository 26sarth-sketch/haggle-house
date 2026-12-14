// THE CUSTOMER AGENT: each customer is a Gemini agent that looks things up
// with tools (including RAG) before deciding how to respond to the player's offer.
import "server-only";
import { runAgent, type AgentTool, type TraceStep } from "./agent";
import type { ToolDeclaration } from "./gemini";
import { searchKnowledge, summarisePlayer, type HaggleRecord } from "./rag";
import type { CustomerTruth, Decision, HaggleContext, ItemTruth } from "../game/engine";

export interface ChatLine {
  who: "player" | "customer";
  text: string;
}

export interface CustomerTurnInput {
  customer: CustomerTruth;
  item: ItemTruth; // the item being haggled over
  ctx: HaggleContext;
  inspected: boolean;
  history: HaggleRecord[];
  transcript: ChatLine[];
}

const decisionTool: ToolDeclaration = {
  name: "make_decision",
  description: "Give your final response to the shop owner's latest price. Call this once you have the information you need.",
  parameters: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["accept", "counter", "walk"], description: "accept the owner's price, counter with a new price, or walk out" },
      price: { type: "number", description: "If counter: your new price in coins. If accept: the owner's price. If walk: 0." },
      reply: { type: "string", description: "What you say out loud to the shop owner, in character, like a quick shout across a shop counter: 12 words at most. Never reveal your secret limit." },
      reasoning: { type: "string", description: "1-2 plain-English sentences explaining your decision and what you learned from your tools, for the 'AI thinking' panel." },
    },
    required: ["action", "price", "reply", "reasoning"],
  },
};

// The speech bubble has room for about 160 letters. A longer answer is cut at the end of a word.
const clip = (s: string, max = 160) => {
  if (s.length <= max) return s;
  const cut = s.lastIndexOf(" ", max - 1);
  return s.slice(0, cut > 40 ? cut : max - 1).replace(/[\s,;:.!?-]+$/, "") + "…";
};

export async function runCustomerAgent(input: CustomerTurnInput): Promise<{ decision: Decision; trace: TraceStep[]; model: string; steps: number }> {
  const { customer, item, ctx, inspected, history, transcript } = input;
  const p = customer.persona;
  const isSeller = ctx.role === "seller";
  const roundsLeft = Math.max(0, ctx.patience - ctx.round);

  const tools: AgentTool[] = [
    {
      declaration: {
        name: "get_item_truth",
        description: "Get the secret facts about the item: its real value and whether it is fake. Decided by the game engine.",
      },
      run: () => ({
        item: item.name,
        valueIfGenuine: item.claimedValue,
        isFake: item.isFake,
        realValue: item.trueValue,
        clueFoundByOwner: inspected ? item.hiddenClue : "Owner has not inspected the item yet",
      }),
      summarise: () => `Checked the item's secret facts${item.isFake ? " (I know it's fake)" : ""}.`,
    },
    {
      declaration: {
        name: "get_customer_profile",
        description: "Get your own character profile, patience and secret price limit.",
      },
      run: () => ({
        name: p.name,
        personality: p.style,
        youAre: isSeller ? "selling this item to the shop" : "buying this item from the shop",
        honest: p.honest,
        secretLimit: isSeller ? `${ctx.limit} (the LOWEST price you will accept)` : `${ctx.limit} (the HIGHEST price you will pay)`,
        yourCurrentPrice: ctx.standing,
        offersSoFar: ctx.round,
        roundsOfPatienceLeft: roundsLeft,
      }),
      summarise: () => `Checked my profile: ${roundsLeft} round(s) of patience left.`,
    },
    {
      declaration: {
        name: "evaluate_offer",
        description: "Compare the shop owner's latest price against your current price and your secret limit.",
      },
      run: () => {
        const within = isSeller ? ctx.offer >= ctx.limit : ctx.offer <= ctx.limit;
        return {
          ownerPrice: ctx.offer,
          yourCurrentPrice: ctx.standing,
          ownerPriceAsPercentOfYours: Math.round((ctx.offer / ctx.standing) * 100),
          withinYourLimit: within,
          gapToYourLimit: Math.abs(ctx.offer - ctx.limit),
          lowball: isSeller && ctx.offer < ctx.standing * 0.4,
        };
      },
      summarise: () => {
        const within = isSeller ? ctx.offer >= ctx.limit : ctx.offer <= ctx.limit;
        return `Evaluated the offer of ${ctx.offer}: ${within ? "within" : "outside"} my secret limit.`;
      },
    },
    {
      declaration: {
        name: "search_knowledge",
        description: "Search the appraisal and haggling guide (RAG) for tips relevant to this situation.",
        parameters: {
          type: "object",
          properties: { query: { type: "string", description: "What you want to know, e.g. 'con artist tactics when a flaw is found'" } },
          required: ["query"],
        },
      },
      run: async (args) => {
        const { notes, method } = await searchKnowledge(String(args.query ?? ""));
        return { method, notes: notes.map((n) => n.text) };
      },
      summarise: (args) => `Searched the haggling guide (RAG): "${String(args.query ?? "")}".`,
    },
    {
      declaration: {
        name: "recall_player_history",
        description: "Recall how this shop owner has haggled in previous deals (their habits).",
      },
      run: () => summarisePlayer(history),
      summarise: () => `Recalled the owner's habits: ${summarisePlayer(history).summary}`,
    },
  ];

  const system = [
    `You are ${p.name}, a customer in a pawn shop game called Haggle House. Personality: ${p.style}.`,
    isSeller
      ? `You are SELLING your ${item.name} to the shop owner (the player).`
      : `You are BUYING a ${item.name} from the shop owner (the player).`,
    p.honest
      ? "You are honest about the item."
      : "You are a CON ARTIST. The item is fake, but you must never admit it. Insist it is genuine, deflect doubts, and use con-artist tactics.",
    "How to work: on your FIRST turn, call all the information tools you need at once (get_item_truth, get_customer_profile, evaluate_offer, recall_player_history, and search_knowledge with a specific question). On your NEXT turn, call make_decision.",
    "Rules: never reveal your secret limit. Your reply must be in character, punchy, at most 12 words, and must mention your price if you counter.",
    "Use the player's habits against them, and use the guide's tips. Keep it fun and dramatic. This is a game with fake coins.",
  ].join("\n");

  const recent = transcript.slice(-6).map((l) => `${l.who === "player" ? "Shop owner" : p.name}: ${l.text}`).join("\n");
  const userMessage = [
    recent ? `Conversation so far:\n${recent}` : "This is the start of the haggle.",
    isSeller
      ? `The shop owner offers ${ctx.offer} coins for your ${item.name}. Your current asking price is ${ctx.standing}.`
      : `The shop owner asks ${ctx.offer} coins for the ${item.name}. Your current bid is ${ctx.standing}.`,
    `This is offer number ${ctx.round}. You have patience for ${ctx.patience} offers in total.`,
    inspected ? `The shop owner inspected the item and noticed: "${item.hiddenClue}".` : "",
  ].filter(Boolean).join("\n");

  const result = await runAgent({ system, userMessage, tools, finalTool: decisionTool, maxSteps: 4 });
  const f = result.final;
  const decision: Decision = {
    action: (["accept", "counter", "walk"].includes(String(f.action)) ? f.action : "counter") as Decision["action"],
    price: Number(f.price) || 0,
    reply: clip(String(f.reply ?? "...")),
    reasoning: String(f.reasoning ?? "").slice(0, 400),
  };
  return { decision, trace: result.trace, model: result.model, steps: result.steps };
}
