// THE DAY PLANNER AGENT: before each day, Gemini looks at how the player is doing
// and chooses the difficulty (adaptive difficulty). The engine then clamps its
// choices so each day is always harder than the last.
import "server-only";
import { runAgent, type AgentTool, type TraceStep } from "./agent";
import type { ToolDeclaration } from "./gemini";
import { searchKnowledge, summarisePlayer, type HaggleRecord } from "./rag";
import { BASE_PLANS } from "../game/engine";

export interface Performance {
  day: number; // the day about to start
  cash: number;
  profit: number;
  strikes: number;
  fakesBought: number;
  fakesSpotted: number;
  deals: number;
}

const planTool: ToolDeclaration = {
  name: "set_day_plan",
  description: "Set tomorrow's difficulty and the morning market news headline.",
  parameters: {
    type: "object",
    properties: {
      conRate: { type: "number", description: "Chance (0-1) that a seller is a con artist." },
      patience: { type: "number", description: "How many offers customers tolerate (2-5)." },
      sellerMarkup: { type: "number", description: "How much sellers inflate asking prices (1.2-1.8)." },
      buyerGenerosity: { type: "number", description: "How much buyers pay relative to true value (0.8-1.3)." },
      news: { type: "string", description: "A fun one-line 'market news' headline for the day, hinting at the difficulty. Max 18 words." },
      reasoning: { type: "string", description: "1-2 plain-English sentences: why you chose this difficulty for this player." },
    },
    required: ["conRate", "patience", "sellerMarkup", "buyerGenerosity", "news", "reasoning"],
  },
};

export async function runPlannerAgent(perf: Performance, history: HaggleRecord[]): Promise<{ plan: Record<string, unknown>; trace: TraceStep[]; model: string }> {
  const base = BASE_PLANS[perf.day] ?? BASE_PLANS[3];
  const tools: AgentTool[] = [
    {
      declaration: { name: "get_player_performance", description: "Get the player's results so far (cash, profit, strikes, fakes)." },
      run: () => ({ ...perf, startingCash: 5000 }),
      summarise: () => `Checked performance: profit ${perf.profit}, strikes ${perf.strikes}, fakes bought ${perf.fakesBought}.`,
    },
    {
      declaration: { name: "get_base_difficulty", description: "Get the standard difficulty settings for this day." },
      run: () => base,
      summarise: () => `Looked up the standard settings for Day ${perf.day}.`,
    },
    {
      declaration: { name: "recall_player_history", description: "Recall the player's haggling habits." },
      run: () => summarisePlayer(history),
      summarise: () => "Recalled the player's haggling habits.",
    },
    {
      declaration: {
        name: "search_knowledge",
        description: "Search the haggling guide (RAG).",
        parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      },
      run: async (args) => ({ notes: (await searchKnowledge(String(args.query ?? ""))).notes.map((n) => n.text) }),
      summarise: (args) => `Searched the guide (RAG): "${String(args.query ?? "")}".`,
    },
  ];

  const system = [
    "You are the Market Master of Haggle House, a pawn shop game. The game has three levels (the player sees Level 1, Level 2, Level 3; in the code a level is a \"day\"). You secretly set each level's difficulty so the game stays challenging but fair.",
    "Each level must be harder than the one before. Within that, make it a bit harder if the player is doing well (high profit, few strikes) and a little easier if they are struggling. Stay close to the base settings for the level.",
    "When you write the news headline or your reasoning, say \"level\", never \"day\".",
    "On your first turn, call the information tools you need at once. On your next turn, call set_day_plan.",
  ].join("\n");

  const result = await runAgent({
    system,
    userMessage: `Level ${perf.day} is about to start. Plan it.`,
    tools,
    finalTool: planTool,
    maxSteps: 3,
  });
  return { plan: result.final, trace: result.trace, model: result.model };
}
