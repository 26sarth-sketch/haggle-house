// THE GAME ENGINE: the rules of Haggle House.
// It decides the truth (real values, fakes, each customer's limits) and
// checks every decision the AI makes. Gemini can act, but it cannot break these rules.

import { CATALOG, CON_PERSONAS, HONEST_PERSONAS, type Persona } from "./catalog";

export type Role = "seller" | "buyer";
export type Action = "accept" | "counter" | "walk";

// ---------- Day plan (difficulty), chosen by the AI and clamped by the engine ----------
export interface DayPlan {
  day: number;
  conRate: number; // chance a seller is a con artist (0 to 0.6)
  patience: number; // offers a customer tolerates (2 to 5)
  sellerMarkup: number; // how much sellers inflate their asking price (1.2 to 1.8)
  buyerGenerosity: number; // how much buyers will pay vs true value (0.8 to 1.3)
  news: string; // one-line "market news" shown at the start of the day
  reasoning: string; // why the AI chose this difficulty
  source: "gemini" | "fallback";
}

export const BASE_PLANS: Record<number, Omit<DayPlan, "news" | "reasoning" | "source">> = {
  1: { day: 1, conRate: 0.15, patience: 4, sellerMarkup: 1.35, buyerGenerosity: 1.15 },
  2: { day: 2, conRate: 0.3, patience: 3, sellerMarkup: 1.5, buyerGenerosity: 1.05 },
  3: { day: 3, conRate: 0.45, patience: 3, sellerMarkup: 1.65, buyerGenerosity: 0.95 },
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// The AI may adjust difficulty, but only within a band around each day's base,
// so Day 3 is always harder than Day 1 (handbook: "each harder than the last").
export function clampPlan(day: number, p: Partial<DayPlan>): Omit<DayPlan, "news" | "reasoning" | "source"> {
  const b = BASE_PLANS[day] ?? BASE_PLANS[3];
  return {
    day,
    conRate: clamp(Number(p.conRate ?? b.conRate), b.conRate - 0.1, b.conRate + 0.15),
    patience: Math.round(clamp(Number(p.patience ?? b.patience), Math.max(2, b.patience - 1), b.patience + 1)),
    sellerMarkup: clamp(Number(p.sellerMarkup ?? b.sellerMarkup), b.sellerMarkup - 0.1, b.sellerMarkup + 0.15),
    buyerGenerosity: clamp(Number(p.buyerGenerosity ?? b.buyerGenerosity), b.buyerGenerosity - 0.15, b.buyerGenerosity + 0.1),
  };
}

// ---------- Random numbers you can repeat (same seed = same day) ----------
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function makeRng(seed: string) {
  let a = hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(rng: () => number, arr: T[]) => arr[Math.floor(rng() * arr.length)];
const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);

// ---------- The truth about an item and a customer ----------
export interface ItemTruth {
  key: string;
  name: string;
  emoji: string;
  category: string;
  claimedValue: number; // what it would be worth if genuine
  isFake: boolean;
  trueValue: number; // what it is REALLY worth
  visibleClue: string;
  hiddenClue: string; // revealed by Inspect
  restored?: boolean; // cleaned up at the workbench (once per item)
}

export interface CustomerTruth {
  id: string;
  role: Role;
  persona: Persona;
  patience: number;
  // seller fields
  item?: ItemTruth;
  askPrice?: number; // opening asking price
  floor?: number; // the lowest price the seller will secretly accept
  // buyer fields
  generosity?: number; // buyer pays up to trueValue * generosity
}

// The slots in a day: S = seller walks in, B = buyer walks in.
const DAY_SLOTS: Role[] = ["seller", "seller", "buyer", "seller", "buyer", "buyer"];

export function generateDay(seed: string, plan: Omit<DayPlan, "news" | "reasoning" | "source">): CustomerTruth[] {
  const rng = makeRng(`${seed}:day${plan.day}`);
  const usedPersonas = new Set<string>();
  const customers: CustomerTruth[] = [];

  DAY_SLOTS.forEach((role, index) => {
    const id = `d${plan.day}c${index}`;
    if (role === "seller") {
      const isCon = rng() < plan.conRate;
      const pool = (isCon ? CON_PERSONAS : HONEST_PERSONAS).filter((p) => !usedPersonas.has(p.key));
      const persona = pick(rng, pool.length ? pool : isCon ? CON_PERSONAS : HONEST_PERSONAS);
      usedPersonas.add(persona.key);

      const cat = pick(rng, CATALOG);
      const claimedValue = round10(cat.minValue + rng() * (cat.maxValue - cat.minValue));
      const isFake = isCon; // con artists always sell fakes; honest sellers never do
      const trueValue = isFake ? round10(claimedValue * (0.08 + rng() * 0.1)) : claimedValue;
      // Day 3 fakes are subtler: inspection sometimes shows only a neutral clue.
      const subtle = isFake && plan.day >= 3 && rng() < 0.35;
      const hiddenClue = isFake
        ? subtle ? pick(rng, cat.neutralClues) + " (nothing obviously wrong)" : pick(rng, cat.fakeClues)
        : pick(rng, cat.realClues);

      const askPrice = round10(claimedValue * plan.sellerMarkup * (0.95 + rng() * 0.1));
      // Honest sellers accept 60-80% of the true value. Con artists will take
      // anything above about 2x what the fake is really worth.
      const floor = isFake
        ? round10(Math.max(trueValue * 2, claimedValue * (0.25 + rng() * 0.15)))
        : round10(claimedValue * (0.6 + rng() * 0.2));

      customers.push({
        id, role, persona,
        patience: plan.patience + (persona.key === "dave" ? -1 : persona.key === "hank" ? 1 : 0),
        item: {
          key: cat.key, name: cat.name, emoji: cat.emoji, category: cat.category,
          claimedValue, isFake, trueValue,
          visibleClue: pick(rng, cat.neutralClues), hiddenClue,
        },
        askPrice, floor,
      });
    } else {
      const pool = HONEST_PERSONAS.filter((p) => !usedPersonas.has(p.key));
      const persona = pick(rng, pool.length ? pool : HONEST_PERSONAS);
      usedPersonas.add(persona.key);
      customers.push({
        id, role, persona,
        patience: plan.patience,
        generosity: plan.buyerGenerosity * (0.9 + rng() * 0.2),
      });
    }
  });
  return customers;
}

// What the phone is allowed to see (no secrets).
export interface PublicCustomer {
  id: string;
  key: string; // persona key, used to draw the cartoon face
  role: Role;
  name: string;
  emoji: string;
  tagline: string;
  patience: number;
  item?: { name: string; emoji: string; category: string; visibleClue: string; hiddenClue: string };
  askPrice?: number;
}

export function toPublic(c: CustomerTruth): PublicCustomer {
  return {
    id: c.id, key: c.persona.key, role: c.role, name: c.persona.name, emoji: c.persona.emoji,
    tagline: c.persona.tagline, patience: c.patience,
    item: c.item && {
      name: c.item.name, emoji: c.item.emoji, category: c.item.category,
      visibleClue: c.item.visibleClue, hiddenClue: c.item.hiddenClue,
    },
    askPrice: c.askPrice,
  };
}

// ---------- One haggle ----------
// A haggle is always: the PLAYER proposes a price, the CUSTOMER responds.
// - Seller customer (player is buying): customer's "standing price" is their current ask.
// - Buyer customer (player is selling): customer's "standing price" is their current bid.
export interface HaggleContext {
  role: Role;
  offer: number; // the player's proposed price
  standing: number; // customer's current ask (seller) or bid (buyer)
  round: number; // 1 = first offer
  patience: number;
  limit: number; // seller: floor (lowest they accept). buyer: ceiling (highest they pay)
}

export interface Decision {
  action: Action;
  price: number; // deal price (accept) or new standing price (counter)
  reply: string;
  reasoning: string;
}

export function buyerCeiling(item: ItemTruth, generosity: number) {
  return round10(item.trueValue * generosity);
}
export function buyerOpening(item: ItemTruth, generosity: number) {
  return round10(buyerCeiling(item, generosity) * 0.55);
}

// The VALIDATOR: fixes any AI decision that breaks the rules.
// Returns the safe decision plus a note if something had to be corrected.
export function validateDecision(ctx: HaggleContext, d: Decision): { decision: Decision; corrected: string | null } {
  const { role, offer, standing, round, patience, limit } = ctx;
  let corrected: string | null = null;
  let { action, price } = d;
  price = Math.round(Number(price) || 0);

  const offerIsGoodEnough = role === "seller" ? offer >= standing : offer <= standing;
  const offerWithinLimit = role === "seller" ? offer >= limit : offer <= limit;

  if (offerIsGoodEnough) {
    // The player met the customer's own price: the customer must accept.
    if (action !== "accept") corrected = "Player met the customer's price, so the deal is forced through.";
    return { decision: { ...d, action: "accept", price: offer }, corrected };
  }

  if (action === "accept") {
    if (!offerWithinLimit) {
      corrected = "AI tried to accept a price beyond the customer's secret limit; changed to a counter-offer.";
      action = "counter";
    } else {
      return { decision: { ...d, action: "accept", price: offer }, corrected };
    }
  }

  if (round >= patience && action !== "walk") {
    if (offerWithinLimit && action === "counter") {
      // Out of patience but the offer is acceptable: take it rather than walk.
      return { decision: { ...d, action: "accept", price: offer }, corrected: "Customer ran out of patience; accepted the acceptable offer." };
    }
    return { decision: { ...d, action: "walk", price: 0 }, corrected: corrected ?? "Customer ran out of patience." };
  }

  if (action === "counter") {
    if (role === "seller") {
      // New ask must be: below the old ask, above the player's offer, at or above the floor.
      const lo = Math.max(limit, offer + 10);
      const hi = standing - 10;
      const safe = lo > hi ? standing : round10(clamp(price, lo, hi));
      if (safe !== price) corrected = corrected ?? `Counter-offer adjusted from ${price} to ${safe} to stay within the rules.`;
      price = safe;
    } else {
      // New bid must be: above the old bid, below the player's ask, at or below the ceiling.
      const lo = standing + 10;
      const hi = Math.min(limit, offer - 10);
      const safe = lo > hi ? standing : round10(clamp(price, lo, hi));
      if (safe !== price) corrected = corrected ?? `Counter-offer adjusted from ${price} to ${safe} to stay within the rules.`;
      price = safe;
    }
  }
  if (action === "walk") price = 0;
  return { decision: { ...d, action, price }, corrected };
}

// ---------- The FALLBACK: a simple formula used when Gemini is unavailable ----------
const LINES = {
  honest: {
    accept: ["Deal! Pleasure doing business.", "Alright, you've got yourself a deal.", "Fair enough. It's yours."],
    counter: ["Hmm, that's a bit low. How about {p}?", "I can't go that far. {p} and we shake hands.", "Meet me halfway: {p}."],
    walk: ["Sorry, that's too far apart. I'll try elsewhere.", "We're not going to agree. Goodbye!"],
  },
  con: {
    accept: ["Wonderful! You've got a real treasure there.", "Done! You won't regret this, friend."],
    counter: ["Ha! For a piece like this? {p}, final offer.", "You insult me. {p}, and only because I like you."],
    walk: ["Clearly you don't recognise quality. Good day!", "I have other buyers lined up. Farewell!"],
  },
};

export function fallbackDecision(ctx: HaggleContext, honest: boolean): Decision {
  const { role, offer, standing, round, patience, limit } = ctx;
  const lines = honest ? LINES.honest : LINES.con;
  const say = (arr: string[], p = 0) => arr[(round + p) % arr.length].replace("{p}", p.toLocaleString("en-IN"));
  const withinLimit = role === "seller" ? offer >= limit : offer <= limit;
  const midpoint = round10((offer + standing) / 2);
  const closeEnough = role === "seller" ? offer >= (limit + standing) / 2 : offer <= (limit + standing) / 2;

  if (withinLimit && (closeEnough || round >= patience - 1)) {
    return { action: "accept", price: offer, reply: say(lines.accept), reasoning: "Fallback rule: the offer is within my limit and close enough to my price, so I accept." };
  }
  if (round >= patience) {
    return { action: "walk", price: 0, reply: say(lines.walk), reasoning: "Fallback rule: I'm out of patience and the offer is still not acceptable." };
  }
  const counter = role === "seller" ? Math.max(limit, midpoint) : Math.min(limit, midpoint);
  return { action: "counter", price: counter, reply: say(lines.counter, counter), reasoning: "Fallback rule: counter at the midpoint between our prices, never past my limit." };
}

// ---------- Scoring ----------
export const START_CASH = 5000;
export const MAX_STRIKES = 3;
export const SCORE = {
  fakeSpottedBonus: 150, // passing on a seller who was a con artist
  quickDealBonus: 50, // closing a deal in 2 offers or fewer
};
