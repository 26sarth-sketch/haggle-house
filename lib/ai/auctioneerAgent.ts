// THE AUCTIONEER AGENT: before the morning auction, Gemini studies the crate,
// the rival bidders and the player's habits, then secretly decides how high
// each rival will go. The engine clamps those numbers so they stay fair.
import "server-only";
import { runAgent, type AgentTool, type TraceStep } from "./agent";
import type { ToolDeclaration } from "./gemini";
import { searchKnowledge, summarisePlayer, type HaggleRecord } from "./rag";
import { RIVALS, rivalBidBand, type LotTruth } from "../game/auction";

const finalTool: ToolDeclaration = {
  name: "set_rival_bids",
  description: "Set each rival's secret maximum bid and the auctioneer's opening hype line.",
  parameters: {
    type: "object",
    properties: {
      bruno: { type: "number", description: "Big Bruno's secret maximum bid in coins." },
      pam: { type: "number", description: "Penny Pam's secret maximum bid in coins." },
      dot: { type: "number", description: "Duchess Dot's secret maximum bid in coins." },
      hype: { type: "string", description: "The auctioneer's exciting opening line about the crate. Max 20 words. Do not reveal what is inside." },
      reasoning: { type: "string", description: "1-2 plain-English sentences: why you set the rivals this way for this player." },
    },
    required: ["bruno", "pam", "dot", "hype", "reasoning"],
  },
};

export async function runAuctioneerAgent(lot: LotTruth, day: number, history: HaggleRecord[]): Promise<{ final: Record<string, unknown>; trace: TraceStep[]; model: string }> {
  const band = rivalBidBand(day, lot.total);
  const tools: AgentTool[] = [
    {
      declaration: { name: "get_crate_truth", description: "See what is really inside the crate and its true total value." },
      run: () => ({ label: lot.label, items: lot.items.map((i) => ({ name: i.name, value: i.trueValue, junk: i.category === "junk" })), trueTotal: lot.total }),
      summarise: () => `Checked the crate's secret contents (true total ${lot.total}).`,
    },
    {
      declaration: { name: "get_rivals", description: "Get the rival bidders' personalities and the allowed bid range for today." },
      run: () => ({ rivals: RIVALS.map((r) => ({ key: r.key, name: r.name, style: r.style })), allowedMaxBidRange: band, day }),
      summarise: () => `Looked up the 3 rivals and today's allowed range (${band.min}-${band.max}).`,
    },
    {
      declaration: { name: "recall_player_history", description: "Recall the player's haggling habits." },
      run: () => summarisePlayer(history),
      summarise: () => "Recalled the player's habits.",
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
    "You are the Auctioneer of Haggle House, a pawn shop game. Each morning a mystery crate is auctioned and the player bids against three rival bidders you control.",
    "Secretly set each rival's maximum bid so the auction is exciting but winnable: Bruno is aggressive, Pam is cautious, Dot is rich and stubborn.",
    "Usually at least one rival should go close to the crate's true value, so the player must judge whether it's worth it. If the crate is mostly junk, rivals may overpay to tempt the player into a bad buy.",
    "Use the player's habits: if they always bid high, make rivals push them further; if they're cautious, keep rivals moderate.",
    "On your first turn, call the information tools you need at once. On your next turn, call set_rival_bids.",
  ].join("\n");

  const result = await runAgent({ system, userMessage: `Day ${day} auction is about to start. Set the rivals.`, tools, finalTool, maxSteps: 3 });
  return { final: result.final, trace: result.trace, model: result.model };
}
