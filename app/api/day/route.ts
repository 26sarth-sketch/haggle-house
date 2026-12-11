// POST /api/day: plan a new day (adaptive difficulty) and create its customers.
import { BASE_PLANS, clampPlan, generateDay, toPublic, type DayPlan } from "@/lib/game/engine";
import { runPlannerAgent, type Performance } from "@/lib/ai/plannerAgent";
import { describeError, hasKey, withTimeout } from "@/lib/ai/gemini";
import { seal } from "@/lib/server/seal";
import { logEvent } from "@/lib/server/log";
import type { HaggleRecord } from "@/lib/ai/rag";
import type { TraceStep } from "@/lib/ai/agent";

const FALLBACK_NEWS: Record<number, string> = {
  1: "Quiet Monday on Market Street. Honest folk out shopping.",
  2: "Rumours of smooth talkers in town. Keep your eyes open.",
  3: "Police warn of a wave of forgeries. Trust no one.",
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const day = Math.min(3, Math.max(1, Number(body.day) || 1));
  const seed = String(body.seed || "seed").slice(0, 64);
  const perf: Performance = { day, cash: 5000, profit: 0, strikes: 0, fakesBought: 0, fakesSpotted: 0, deals: 0, ...(body.perf ?? {}), };
  perf.day = day;
  const history: HaggleRecord[] = Array.isArray(body.history) ? body.history.slice(-20) : [];

  const started = Date.now();
  let source: DayPlan["source"] = "fallback";
  let raw: Record<string, unknown> = BASE_PLANS[day];
  let trace: TraceStep[] = [];
  let error: string | null = null;
  let model = "";

  if (hasKey()) {
    try {
      const r = await withTimeout(runPlannerAgent(perf, history), Number(process.env.AGENT_TIMEOUT_MS) || 9000, "Planner");
      raw = r.plan;
      trace = r.trace;
      model = r.model;
      source = "gemini";
    } catch (e) {
      error = describeError(e);
    }
  } else {
    error = "No API key configured";
  }

  const clamped = clampPlan(day, raw as Partial<DayPlan>);
  const plan: DayPlan = {
    ...clamped,
    news: source === "gemini" ? String(raw.news ?? FALLBACK_NEWS[day]).slice(0, 160) : FALLBACK_NEWS[day],
    reasoning: source === "gemini" ? String(raw.reasoning ?? "").slice(0, 300) : "Standard difficulty for this day (built-in rules).",
    source,
  };

  const customers = generateDay(seed, clamped).map((c) => ({ ...toPublic(c), token: seal(c) }));

  await logEvent("day_plan", {
    player: body.player, sessionId: body.sessionId, day, source, model, error,
    ms: Date.now() - started, plan: clamped, perf,
  });

  return Response.json({
    plan: { day: plan.day, news: plan.news, reasoning: plan.reasoning, source: plan.source, patience: plan.patience, trace, error },
    customers,
  });
}
