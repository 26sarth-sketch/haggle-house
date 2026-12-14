// DAILY MISSIONS: three small goals each day, so there is always something to aim for.
// One is about the auction, one about the shop counter, and one is a skill challenge.
export type MissionEvent = "lotWon" | "lotProfit" | "lotCheap" | "lotBig" | "goodSale" | "bigSale" | "quickDeal" | "boughtReal" | "inspect" | "spotFake" | "restored" | "mint";
export interface Mission { event: MissionEvent; text: string; goal: number; count: number }
export const MISSION_STARS = 150;
export const MISSION_XP = 30;

type Def = Omit<Mission, "count"> & { from?: number }; // `from` = first day it can appear
const POOLS: Def[][] = [
  [
    { event: "lotWon", text: "Win 2 containers", goal: 2 },
    { event: "lotProfit", text: "Make a profit on a container", goal: 1 },
    { event: "lotCheap", text: "Win a container for under 1,000", goal: 1 },
    { event: "lotBig", text: "Make 400 profit on one container", goal: 1, from: 2 },
  ],
  [
    { event: "goodSale", text: "Sell 2 items for a profit", goal: 2 },
    { event: "bigSale", text: "Make 300 profit on one sale", goal: 1 },
    { event: "boughtReal", text: "Buy a genuine item from a customer", goal: 1 },
    { event: "spotFake", text: "Turn away a fake", goal: 1, from: 2 },
  ],
  [
    { event: "restored", text: "Restore a find at the workbench", goal: 1 },
    { event: "inspect", text: "Inspect 3 items before you pay", goal: 3 },
    { event: "quickDeal", text: "Close a deal in 2 offers or fewer", goal: 1 },
    { event: "mint", text: "Restore a find to mint condition", goal: 1, from: 2 },
  ],
];

// The same seed and day always give the same missions.
export function missionsFor(seed: string, day: number): Mission[] {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return POOLS.map((pool, i) => {
    const open = pool.filter((m) => day >= (m.from ?? 1));
    const m = open[((h >>> (i * 5)) + day - 1) % open.length]; // moves on by one each day, so days differ
    return { event: m.event, text: m.text, goal: m.goal, count: 0 };
  });
}
export const isDone = (m: Mission) => m.count >= m.goal;
