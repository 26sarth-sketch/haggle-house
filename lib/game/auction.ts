// THE AUCTION ROUND: each morning three containers are auctioned, one after another.
// The engine decides what is really inside and caps how high rivals may bid.
// The Auctioneer AI agent chooses each rival's secret maximum (within those caps).
import { CATALOG } from "./catalog";
import { makeRng, type ItemTruth } from "./engine";
import { CONTAINERS, type ContainerKey } from "./containers";

export interface Rival {
  key: string;
  name: string;
  style: string;
  look: string;
}

// Five regulars at the yard. Three of them turn up each day.
export const RIVALS: Rival[] = [
  { key: "rose", name: "Rose", style: "aggressive: bids fast and big, hates losing", look: "rose" },
  { key: "vinnie", name: "Vinnie", style: "bluffer: acts rich and confident, but folds when it gets real", look: "vinnie" },
  { key: "hank", name: "Hank", style: "cautious: counts every coin, drops out early when it gets pricey", look: "hank" },
  { key: "tiffany", name: "Tiffany", style: "sniper: stays quiet, then pounces at the last second", look: "tiffany" },
  { key: "cordelia", name: "Cordelia", style: "trash-talker: rich, stubborn and rude, goes high for shiny things", look: "cordelia" },
];

// Which three rivals turn up today (the same for everyone with the same seed).
export function rivalsForDay(seed: string, day: number): Rival[] {
  const rng = makeRng(`${seed}:rivals${day}`);
  return [...RIVALS].map((r) => ({ r, k: rng() })).sort((a, b) => a.k - b.k).slice(0, 3).map((x) => x.r);
}

const JUNK: Omit<ItemTruth, "trueValue">[] = [
  { key: "socks", name: "Box of old socks", emoji: "🧦", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Smells funny", hiddenClue: "Definitely just socks" },
  { key: "lamp", name: "Broken lamp", emoji: "💡", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Wobbly", hiddenClue: "Wiring is fried" },
  { key: "mug", name: "Chipped mug", emoji: "☕", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Says 'World's Best Dad'", hiddenClue: "Big crack" },
  { key: "newspapers", name: "Bundle of old newspapers", emoji: "📰", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Yellow and crumbly", hiddenClue: "Nothing valuable inside" },
  { key: "flowerpot", name: "Cracked flower pot", emoji: "🪴", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Dead plant still in it", hiddenClue: "Split down the side" },
  { key: "duck", name: "Squashed rubber duck", emoji: "🦆", category: "junk", claimedValue: 0, isFake: false, visibleClue: "Squeaks sadly", hiddenClue: "Just a duck" },
];

// JACKPOT treasures: only found in containers, very rarely.
const JACKPOTS: (Omit<ItemTruth, "trueValue" | "claimedValue"> & { min: number; max: number })[] = [
  { key: "fossil", name: "Dinosaur skull fossil", emoji: "🦴", category: "treasure", isFake: false, visibleClue: "Very heavy, wrapped in sacking", hiddenClue: "Museum-grade fossil", min: 3200, max: 5200 },
  { key: "crown", name: "Jewelled royal crown", emoji: "👑", category: "treasure", isFake: false, visibleClue: "Glints under a velvet cloth", hiddenClue: "Real gold and gemstones", min: 3800, max: 6000 },
];

const LABELS = [
  "From a retired musician's attic",
  "Unclaimed storage locker #27",
  "A collector's house clearance",
  "Lost luggage from the airport",
  "A rich aunt's garage",
];

export interface LotTruth {
  id: string;
  label: string;
  container: ContainerKey;
  items: ItemTruth[];
  total: number; // the real total value of everything inside
  visible: number[]; // indexes of items you can see in the open; the rest are mystery boxes
  estimates: Record<number, [number, number]>; // rough value range for each visible item
}

// Every container hides one star item worth chasing; the rest are smaller finds.
const STAR_MULT = 2, REST_MULT = 0.75;

const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);

export function generateLot(seed: string, day: number, containerKey: ContainerKey = "storage"): LotTruth {
  const box = CONTAINERS[containerKey] ?? CONTAINERS.storage;
  const rng = makeRng(`${seed}:lot${day}:${box.key}`);
  const baseJunk = day === 1 ? (rng() < 0.4 ? 1 : 0) : day === 2 ? 1 : rng() < 0.5 ? 1 : 2;
  const junkCount = box.key === "vault" ? 0 : Math.min(box.items - 2, JUNK.length, baseJunk + box.extraJunk);
  const items: ItemTruth[] = [];
  const pool = [...CATALOG];
  for (let i = 0; i < box.items - junkCount; i++) {
    const cat = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const value = round10((round10(cat.minValue + rng() * (cat.maxValue - cat.minValue))) * box.valueMult * (i === 0 ? STAR_MULT : REST_MULT));
    items.push({
      key: cat.key, name: cat.name, emoji: cat.emoji, category: cat.category,
      claimedValue: value, isFake: false, trueValue: value,
      visibleClue: cat.neutralClues[0], hiddenClue: cat.realClues[0],
    });
  }
  // Jackpot! One real item is swapped for a treasure.
  if (items.length && rng() < box.jackpot) {
    const j = JACKPOTS[Math.floor(rng() * JACKPOTS.length)];
    const value = round10(j.min + rng() * (j.max - j.min));
    const { min: _min, max: _max, ...rest } = j;
    void _min; void _max;
    items[Math.floor(rng() * items.length)] = { ...rest, claimedValue: value, trueValue: value };
  }
  const junk = [...JUNK];
  for (let i = 0; i < junkCount; i++) {
    const j = junk.splice(Math.floor(rng() * junk.length), 1)[0];
    items.push({ ...j, trueValue: 10 + Math.round(rng() * 2) * 10 });
  }
  // shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [items[i], items[k]] = [items[k], items[i]];
  }
  // Some items sit out in the open (never the jackpot); the rest stay sealed in boxes.
  const open = items.map((_, i) => i).filter((i) => items[i].category !== "treasure");
  const visible: number[] = [];
  while (visible.length < Math.min(box.visible, open.length)) visible.push(open.splice(Math.floor(rng() * open.length), 1)[0]);
  visible.sort((a, b) => a - b);
  // Inspecting gives a rough range, not the exact value: the true value sits somewhere inside it.
  const estimates: Record<number, [number, number]> = {};
  for (const i of visible) {
    const v = items[i].trueValue;
    estimates[i] = [round10(v * (0.65 + rng() * 0.2)), round10(v * (1.1 + rng() * 0.25))];
  }
  return {
    id: `lot${day}${box.key}`,
    label: LABELS[Math.floor(rng() * LABELS.length)],
    container: box.key,
    items,
    total: items.reduce((s, it) => s + it.trueValue, 0),
    visible,
    estimates,
  };
}

// The engine's limits on rival bids: rivals can't bid absurdly, and they get
// bolder each day (so the auction also gets harder).
export function rivalBidBand(day: number, total: number) {
  return { min: round10(total * 0.35), max: round10(total * (1.0 + day * 0.05)) };
}

export function clampRivalMax(day: number, total: number, value: number) {
  const { min, max } = rivalBidBand(day, total);
  return round10(Math.min(max, Math.max(min, Number(value) || min)));
}

// Built-in formula used if the Auctioneer agent fails.
export function fallbackRivalMax(day: number, total: number, key: string, seed: string): number {
  const rng = makeRng(`${seed}:rival${key}${day}`);
  const BASE: Record<string, [number, number]> = { rose: [0.85, 0.15], vinnie: [0.6, 0.2], hank: [0.5, 0.2], tiffany: [0.75, 0.2], cordelia: [0.7, 0.25] };
  const [lo, spread] = BASE[key] ?? [0.7, 0.2];
  const base = lo + rng() * spread;
  return clampRivalMax(day, total, total * (base + (day - 1) * 0.05));
}

export const openingBid = (total: number) => round10(total * 0.15);
// Each bid adds a step that grows with the price (about 7-15%), so a bidding war settles in
// roughly 8-10 bids instead of 15-20. Testers found the long, small-step wars too slow.
export const bidStep = (high: number) => (high < 300 ? 20 : high < 700 ? 50 : high < 1500 ? 100 : high < 3000 ? 200 : 250);

// What the auction yard pays for anything you don't take to your shop.
export const YARD_RATE = 0.7;
