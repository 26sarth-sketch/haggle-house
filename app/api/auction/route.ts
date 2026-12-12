// POST /api/auction: the morning auction. Three containers a day, one after another.
// mode "start": one container. The Auctioneer agent (or the fallback formula) sets each rival's secret max bid,
//               then the rivals open with a short bidding war.
// mode "bid":   the player bids; rivals answer instantly using their secret max (no AI wait).
//               Vinnie may bluff (bid more than he can afford) and big jumps rattle the nervous rivals.
// mode "read":  the "Read the room" power-up: a vague read on each rival, never the numbers.
// mode "settle": the hammer falls; the winner gets the crate and it is opened.
import { RIVALS, rivalsForDay, bidStep, clampRivalMax, fallbackRivalMax, generateLot, openingBid, type LotTruth } from "@/lib/game/auction";
import { containersForDay, type ContainerKey } from "@/lib/game/containers";
import { runAuctioneerAgent } from "@/lib/ai/auctioneerAgent";
import { describeError, hasKey, withTimeout } from "@/lib/ai/gemini";
import { createHmac } from "crypto";
import { makeRng } from "@/lib/game/engine";
import { dailyNumber } from "@/lib/progress";
import { seal, unseal } from "@/lib/server/seal";
import { logEvent } from "@/lib/server/log";
import type { HaggleRecord } from "@/lib/ai/rag";
import type { TraceStep } from "@/lib/ai/agent";

interface AuctionState {
  lot: LotTruth;
  day: number;
  maxes: Record<string, number>; // each rival's secret max bid
  high: number;
  highBy: string; // "player" or a rival key
  bids: number;
  done: boolean;
  reasoning: string;
  rivals?: string[]; // keys of today's three rivals
  bluff?: string; // the rival who has bluffed on this container (once per container)
  called?: boolean; // the player raised after the bluff, so the bluffer must fold
  sniped?: boolean; // Tiffany has used her last-second bid
  rattled?: boolean; // a big jump has already shaken the nervous rivals
  read?: boolean; // "Read the room" used on this container
  daily?: string; // the daily crate's secret seed (then nothing may be random, so everyone faces the same auction)
  flashes?: number; // flashlight uses so far (1 free, +1 with the Extra Flashlight power-up)
}

// What the flashlight shows: a vague glimpse of one box, never its value.
const GLIMPSE: Record<string, string> = {
  antique: "Something old and ornate", art: "A flat frame under a sheet", coin: "A small heavy pouch",
  collectible: "A neat box, kept with care", electronics: "Cables and a plastic case", fashion: "Fabric and a leather tag",
  instrument: "A long curved case", jewellery: "Something tiny that sparkles", memorabilia: "Signed paper in a sleeve",
  watch: "A little box that ticks", junk: "A soggy, battered box", treasure: "Something heavy under a velvet cloth. It glints!",
};

// Short, punchy lines. Each rival sounds like themselves.
const SHOUTS: Record<string, string[]> = {
  rose: ["MINE!", "Too slow!", "Back off!", "Not today!"],
  vinnie: ["Easy money.", "I got deep pockets, pal.", "Heh. Cute bid.", "Is that all?"],
  hank: ["Hmm… one more.", "Okay… careful now.", "That's nearly my limit.", "Fine. Just this once."],
  tiffany: ["Gotcha.", "Snipe!", "Surprise.", "Mine now."],
  cordelia: ["Is that all, peasant?", "Adorable.", "Pocket change, darling.", "Try harder."],
};
const FOLDS: Record<string, string> = {
  rose: "Ugh! Fine!", vinnie: "Eh, not my kinda junk.", hank: "Too rich for me.", tiffany: "Not worth it.", cordelia: "Keep your junk.",
};
const RATTLED: Record<string, string> = { hank: "Whoa, easy there!", vinnie: "Uh… big spender, huh?" };
const todays = (state: AuctionState) => (state.rivals ? RIVALS.filter((r) => state.rivals!.includes(r.key)) : RIVALS.slice(0, 3));
const pickLine = (arr: string[], n: number) => arr[n % arr.length];

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const mode = String(body.mode || "start");

  if (mode === "start") {
    // THE DAILY CRATE: the server picks the seed from today's date and a secret, so everyone gets the
    // same crate and nobody can work out what's inside ahead of time.
    const dailyNo = body.daily === true ? dailyNumber() : 0;
    const day = dailyNo ? 2 : Math.min(3, Math.max(1, Number(body.day) || 1));
    const seed = dailyNo
      ? createHmac("sha256", process.env.GAME_SECRET || "dev-only-secret-change-me").update(`daily-${dailyNo}`).digest("hex").slice(0, 32)
      : String(body.seed || "seed").slice(0, 64);
    const history: HaggleRecord[] = Array.isArray(body.history) ? body.history.slice(-20) : [];
    const offered = containersForDay(seed, day);
    const lotNo = dailyNo ? 1 + (dailyNo % 3) : Math.min(3, Math.max(1, Number(body.lot) || 1));
    const container = offered[lotNo - 1] as ContainerKey;
    const lot = generateLot(seed, day, container);
    const rivals = rivalsForDay(seed, day);

    const started = Date.now();
    let source: "gemini" | "fallback" = "fallback";
    let trace: TraceStep[] = [];
    let error: string | null = null;
    let model = "";
    let raw: Record<string, unknown> = {};
    if (dailyNo) {
      error = "Daily crate: fixed rivals, so it's fair for everyone"; // the AI varies a little each time, the formula doesn't
    } else if (hasKey()) {
      try {
        const r = await withTimeout(runAuctioneerAgent(lot, day, history, rivals), Number(process.env.AGENT_TIMEOUT_MS) || 9000, "Auctioneer");
        raw = r.final; trace = r.trace; model = r.model; source = "gemini";
      } catch (e) { error = describeError(e); }
    } else error = "No API key configured";

    // VALIDATOR: rival max bids are clamped to the engine's allowed range.
    const maxes: Record<string, number> = {};
    for (const r of rivals) {
      maxes[r.key] = source === "gemini" ? clampRivalMax(day, lot.total, Number(raw[r.key])) : fallbackRivalMax(day, lot.total, r.key, seed);
    }
    const opening = openingBid(lot.total);
    // A rival who can afford it opens the bidding, then the rivals fight it up a little
    // (each only while they still have plenty of room under their secret max).
    // Tiffany keeps quiet early on; she only opens if nobody else can.
    const opener = [...rivals].sort((a, b) => Number(a.key === "tiffany") - Number(b.key === "tiffany")).find((r) => maxes[r.key] >= opening)?.key ?? rivals[0].key;
    const war: { key: string; bid: number; line: string }[] = [{ key: opener, bid: opening, line: pickLine(SHOUTS[opener], 0) }];
    let high = opening, by = opener;
    // Kept short on purpose (opener + one answer): the player should be bidding within seconds.
    for (let i = 0; i < 1; i++) {
      const next = high + bidStep(high);
      const r = rivals.find((x) => x.key !== by && maxes[x.key] >= next * 1.4);
      if (!r) break;
      high = next; by = r.key;
      war.push({ key: r.key, bid: high, line: pickLine(SHOUTS[r.key], i + 1) });
    }
    const hype = source === "gemini" && raw.hype ? String(raw.hype).slice(0, 140) : `Who wants this mystery crate? ${lot.label}! Bidding starts now!`;
    const reasoning = source === "gemini" ? String(raw.reasoning ?? "").slice(0, 300) : "Rivals set by the built-in formula.";

    const state: AuctionState = { lot, day, maxes, high, highBy: by, bids: 0, done: false, reasoning, rivals: rivals.map((r) => r.key), daily: dailyNo ? seed : undefined };
    // What the player sees: items in the open (with a rough value range) and sealed mystery boxes.
    const slots = lot.items.map((it, i) => lot.visible.includes(i)
      ? { visible: true, name: it.name, emoji: it.emoji, low: lot.estimates[i][0], high: lot.estimates[i][1] }
      : { visible: false });
    await logEvent("auction", { player: body.player, sessionId: body.sessionId, day, daily: dailyNo || undefined, mode, total: lot.total, maxes, source, model, ms: Date.now() - started, error });

    return Response.json({
      label: lot.label, count: lot.items.length, container, lot: lotNo, slots, daily: dailyNo || undefined,
      rivals: rivals.map((r) => ({ key: r.key, name: r.name, look: r.look })),
      hype, war, high, highBy: by, step: bidStep(high),
      ai: { source, model, ms: Date.now() - started, error, trace: trace.map((t) => ({ tool: t.tool, note: t.tool === "get_crate_truth" ? "Checked the crate's secret contents." : t.note })) },
      stateToken: seal(state),
    });
  }

  let state: AuctionState;
  try { state = unseal<AuctionState>(String(body.stateToken)); } catch { return Response.json({ error: "Invalid auction data" }, { status: 400 }); }
  if (state.done) return Response.json({ error: "This auction is over" }, { status: 400 });

  if (mode === "bid") {
    const amount = Math.round(Number(body.amount));
    if (!Number.isFinite(amount) || amount < state.high + 10 || amount > 100000) return Response.json({ error: "Bid must beat the current high bid" }, { status: 400 });
    const before = state.high;
    state.high = amount;
    state.highBy = "player";
    state.bids += 1;
    // A big jump (4 steps or more) rattles the nervous rivals, once per container: they'll stop a little sooner.
    let rattled: { key: string; line: string }[] = [];
    if (!state.rattled && amount - before >= bidStep(before) * 4) {
      state.rattled = true;
      rattled = todays(state).filter((r) => RATTLED[r.key] && state.maxes[r.key] > before).map((r) => ({ key: r.key, line: RATTLED[r.key] }));
      for (const r of rattled) state.maxes[r.key] = Math.round((state.maxes[r.key] * 0.92) / 10) * 10;
    }
    // Rivals who can still afford to beat it may jump in (the boldest first).
    const next = amount + bidStep(amount);
    // Tiffany waits: until she has sniped, she never answers straight away (see "settle").
    const willing = todays(state).filter((r) => state.maxes[r.key] >= next && (r.key !== "tiffany" || state.sniped)).sort((a, b) => state.maxes[b.key] - state.maxes[a.key]);
    // Vinnie's bluff: nobody else is left and he can't really afford it, but he bids anyway. Raise again and he folds.
    const vinnie = todays(state).find((r) => r.key === "vinnie");
    const bluffing = !willing.length && !!vinnie && !state.bluff && state.maxes.vinnie < next && next <= state.maxes.vinnie * 1.3 && (state.daily ? makeRng(`${state.daily}:bluff`)() : Math.random()) < 0.6;
    const calledNow = !!state.bluff && !state.called;
    if (calledNow) state.called = true;
    const folded = todays(state)
      .filter((r) => !(bluffing && r.key === "vinnie"))
      .filter((r) => (calledNow && r.key === state.bluff) || (state.maxes[r.key] < next && state.maxes[r.key] >= before - bidStep(before)))
      .map((r) => ({ key: r.key, line: calledNow && r.key === state.bluff ? "Eh… I was bluffing." : FOLDS[r.key] }));
    let rival: { key: string; bid: number; line: string } | null = null;
    if (bluffing) {
      state.bluff = "vinnie";
      state.high = next;
      state.highBy = "vinnie";
      rival = { key: "vinnie", bid: next, line: pickLine(SHOUTS.vinnie, state.bids) };
    } else if (willing.length) {
      const r = willing[state.bids % willing.length === 0 ? 0 : Math.min(willing.length - 1, state.bids % 2)];
      const jump = r.key === "rose" ? bidStep(amount) * 2 : bidStep(amount); // Rose jumps big
      const bid = Math.min(state.maxes[r.key], amount + jump);
      state.high = bid;
      state.highBy = r.key;
      rival = { key: r.key, bid, line: pickLine(SHOUTS[r.key], state.bids) };
    }
    return Response.json({ high: state.high, highBy: state.highBy, step: bidStep(state.high), rival, folded, rattled, stateToken: seal(state) });
  }

  if (mode === "read") {
    if (state.read) return Response.json({ error: "You've already read this room" }, { status: 400 });
    state.read = true;
    const reads = Object.fromEntries(todays(state).map((r) => {
      const max = state.maxes[r.key];
      const left = (max - state.high) / Math.max(1, max);
      const read = state.bluff === r.key && state.highBy === r.key ? "bluffing" : left <= 0 ? "out" : left < 0.15 ? "nearly" : left < 0.45 ? "some" : "deep";
      return [r.key, read];
    }));
    return Response.json({ reads, stateToken: seal(state) });
  }

  if (mode === "flash") {
    // Flashlight power-up: a glimpse inside one sealed box (at most 2 per container).
    const index = Math.round(Number(body.index));
    if ((state.flashes ?? 0) >= 2) return Response.json({ error: "Flashlight already used" }, { status: 400 });
    if (!Number.isInteger(index) || index < 0 || index >= state.lot.items.length || state.lot.visible.includes(index)) {
      return Response.json({ error: "Pick a box you can't already see" }, { status: 400 });
    }
    state.flashes = (state.flashes ?? 0) + 1;
    const it = state.lot.items[index];
    return Response.json({ index, glimpse: GLIMPSE[it.category] ?? "Hard to tell", clue: it.visibleClue, stateToken: seal(state) });
  }

  if (mode === "settle") {
    // Tiffany the sniper: you're winning and the hammer is falling… then she pounces (once per container).
    // This lives on the server so it can't be skipped.
    if (state.highBy === "player" && !state.sniped && todays(state).some((r) => r.key === "tiffany")) {
      const next = state.high + bidStep(state.high);
      if (state.maxes.tiffany >= next) {
        state.sniped = true;
        state.high = next;
        state.highBy = "tiffany";
        return Response.json({ snipe: { key: "tiffany", bid: next, line: pickLine(SHOUTS.tiffany, state.bids) }, step: bidStep(next), stateToken: seal(state) });
      }
    }
    state.done = true;
    // If a rival holds the bid when the hammer falls, the other rivals don't give up quietly:
    // they bid it up until only the one with the deepest pocket is left.
    let runnerUp: { key: string; bid: number } | null = null; // who fought the winner, so the screen can show the fight
    if (state.highBy !== "player") {
      const ranked = todays(state).map((r) => r.key).sort((a, b) => state.maxes[b] - state.maxes[a]);
      const second = state.maxes[ranked[1]];
      const fight = Math.min(state.maxes[ranked[0]], second + bidStep(second));
      if (fight > state.high) {
        if (ranked[1] && second > state.high) runnerUp = { key: ranked[1], bid: Math.max(state.high, second) };
        state.high = fight; state.highBy = ranked[0];
      }
    }
    const won = state.highBy === "player";
    const realItems = state.lot.items.filter((i) => i.category !== "junk");
    const realTotal = realItems.reduce((s, i) => s + i.trueValue, 0) || 1;
    // Split the price you paid across the real items, so each shelf item shows what it cost you.
    const items = state.lot.items.map((i) => ({
      name: i.name, emoji: i.emoji, category: i.category, trueValue: i.trueValue, junk: i.category === "junk",
      paid: i.category === "junk" ? 0 : Math.round((state.high * i.trueValue) / realTotal),
      itemToken: won && i.category !== "junk" ? seal(i) : undefined,
      jackpot: i.category === "treasure",
    }));
    await logEvent("auction", { player: body.player, sessionId: body.sessionId, day: state.day, mode, won, price: state.high, winner: state.highBy, total: state.lot.total, bids: state.bids });
    return Response.json({
      won, winner: state.highBy, price: state.high, total: state.lot.total, items,
      reasoning: state.reasoning,
      maxes: state.maxes,
      runnerUp,
    });
  }

  return Response.json({ error: "Unknown mode" }, { status: 400 });
}
