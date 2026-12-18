"use client";
// THE MORNING AUCTION: three containers go under the hammer, one after another.
// Each one: 4 seconds to inspect what's in the open (sealed boxes stay a mystery),
// the rivals open with a bidding war, then you Bid or Leave while the auctioneer
// calls "Going once… going twice… SOLD!". Win it, and you choose what goes in your
// van to the shop. Everything else is sold right there at the yard.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Face, { type Mood } from "./Face";
import { You } from "./Cosmetics";
import { rarityFor } from "@/lib/rarity";
import { say, sfx, setMusicHeat } from "@/lib/sound";
import { POWER_INFO, type PowerKey, type Powers } from "./Powers";
import { TIMING, scale, useBeats, type Beat, type Speed } from "@/lib/pacing";
import { buzz } from "@/lib/haptics";
import type { ShareData } from "./ui/ShareCard";
import type { DailyMark, DailyOutcome } from "@/lib/progress";
import { MovingDoor, doorKind } from "./ui/ContainerDoor";
import StorageRoom, { goodsSize, RoomLight, SealedBox, spotsFor, stageFor, Thing } from "./ui/StorageRoom";
import { CountUp, RarityGlow } from "./ui/CrateReveal";
import { HypeEdges } from "./ui/HypeMeter";
import Screen, { useFinger, type Canvas } from "./ui/Screen";
import { Burst, Hand, Round, Splinters, Purse } from "./ui/Fx";
import BidPaddle from "./ui/BidPaddle";
import Crowd, { type Act } from "./ui/Crowd";
import { Overlay } from "./ui/Popup";
import { CONTAINERS, containersForDay, type ContainerKey, type ContainerType } from "@/lib/game/containers";
import Van from "./Van";

interface RivalPublic { key: string; name: string; look: string }
interface Slot { visible: boolean; name?: string; emoji?: string; low?: number; high?: number }
export interface CrateItem { name: string; emoji: string; category: string; trueValue: number; junk: boolean; paid: number; itemToken?: string; jackpot?: boolean }
export interface LotResult { won: boolean; price: number; kept: CrateItem[]; yardCash: number; profit: number }
interface ThinkInfo { reasoning: string; trace: { tool: string; note: string }[]; source: "gemini" | "fallback"; model?: string; ms?: number; error?: string | null; hidden?: boolean }
interface StartResp {
  label: string; count: number; container: ContainerKey; lot: number; slots: Slot[]; rivals: RivalPublic[]; hype: string; daily?: number;
  war: { key: string; bid: number; line: string }[]; high: number; highBy: string; step: number; stateToken: string;
  ai: { source: "gemini" | "fallback"; model: string; ms: number; error: string | null; trace: { tool: string; note: string }[] };
}
interface SettleResp { won: boolean; winner: string; price: number; total: number; items: CrateItem[]; reasoning: string; runnerUp?: { key: string; bid: number } | null }

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
// The AI needs 3-4 seconds to set up a container. The first one starts loading while the player
// is still on the morning screen, so the auction opens without a wait.
const early = new Map<string, Promise<StartResp>>();
const earlyKey = (sessionId: string, seed: string, day: number) => `${sessionId}|${seed}|${day}`;
export function preloadFirstLot(o: { day: number; seed: string; history: unknown[]; player: string; sessionId: string }) {
  const k = earlyKey(o.sessionId, o.seed, o.day);
  if (early.has(k)) return;
  const p = post<StartResp>({ mode: "start", day: o.day, seed: o.seed, history: o.history, player: o.player, sessionId: o.sessionId, lot: 1, daily: false });
  p.catch(() => { early.delete(k); });
  early.set(k, p);
}

export const VAN_SPACE = 3; // items you can take to the shop each day
export const YARD_RATE = 0.7; // what the yard pays for everything else
const LOTS = 3;
const BIG_WIN = 1000; // profit on one container that earns a share card

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Auction error");
  return json as T;
}

type Phase = "loading" | "door" | "inspect" | "war" | "bidding" | "sold" | "open" | "reel" | "van" | "standings" | "error";

// The auctioneer never says the same thing twice in a row.
const ASKS = [(n: string) => `Do I hear ${n}?`, (n: string) => `Now ${n}?`, (n: string) => `Who'll make it ${n}?`, (n: string) => `Anyone for ${n}?`];
const ask = (n: number) => ASKS[Math.floor(Math.random() * ASKS.length)](fmt(n));
// What each rival says when you meet them in the morning.
// Each rival's little reactions, floating off their portrait.
const EMOTES: Record<string, { bid: string; fold: string }> = {
  rose: { bid: "😤", fold: "😡" }, vinnie: { bid: "😎", fold: "😅" }, hank: { bid: "😰", fold: "🙅" },
  tiffany: { bid: "🎯", fold: "🥱" }, cordelia: { bid: "💅", fold: "🙄" },
};
// What "Read the room" tells you about a rival.
type ReadKey = "out" | "nearly" | "some" | "deep" | "bluffing";
const READS: Record<ReadKey, string> = { out: "✋", nearly: "💰", some: "💰💰", deep: "💰💰💰", bluffing: "🎭" };
const TAUNTS: Record<string, string> = {
  rose: "Blink and it's mine!", vinnie: "Deep pockets, baby.", hank: "I never overpay.", tiffany: "Watch your back.", cordelia: "How adorable.",
};

export default function Auction({ day, seed, sessionId, player, history, cash, demo, renderThinking, onLot, onDone, powers, spendPower, speed, onShare, daily = false, onDaily, muted, onMute }: {
  day: number; seed: string; sessionId: string; player: string; history: unknown[]; cash: number; demo: boolean;
  renderThinking: (title: string, info: ThinkInfo) => ReactNode;
  onLot: (r: LotResult) => void;
  onDone: () => void;
  powers: Powers; spendPower: (k: PowerKey) => boolean;
  speed: Speed; muted: boolean; onMute: () => void;
  onShare: (d: ShareData) => void;
  daily?: boolean; onDaily?: (o: DailyOutcome) => void; // the daily challenge: one crate, same for everyone
}) {
  const lotCount = daily ? 1 : LOTS;
  const marks = useRef<DailyMark[]>([]);
  const beats = useBeats(speed); // every rival pause, bubble and call plays through this one queue
  const [lotNo, setLotNo] = useState(1);
  const [phase, setPhase] = useState<Phase>("loading");
  const [data, setData] = useState<StartResp | null>(null);
  const order: ContainerKey[] = daily ? (data ? [data.container] : []) : containersForDay(seed, day);
  const [high, setHigh] = useState(0);
  const [highBy, setHighBy] = useState("");
  const [step, setStep] = useState(50);
  const [call, setCall] = useState("");
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(TIMING.inspect / 1000);
  const [clockTotal, setClockTotal] = useState(TIMING.inspect / 1000); // seconds on the clock when it was last reset
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SettleResp | null>(null);
  const [got, setGot] = useState<Record<number, number>>({}); // which things are out of the container, and in what order
  const shown = Object.keys(got).length;
  const [brain, setBrain] = useState(false); // the "how the AI decided" card
  const [bidOnce, setBidOnce] = useState(false); // stop showing the hand once you've bid
  const [taunt, setTaunt] = useState<{ who: string; id: number; text: string } | null>(null);
  const [ai, setAi] = useState<ThinkInfo | null>(null);
  const [bump, setBump] = useState(0);
  const [door, setDoor] = useState(100); // % of the doorway the roll-up door covers
  const [inspected, setInspected] = useState<Record<number, boolean>>({});
  const [knock, setKnock] = useState<{ i: number; id: number } | null>(null); // a sealed box you just tapped
  const [flashMode, setFlashMode] = useState(false);
  const [flashes, setFlashes] = useState<Record<number, { glimpse: string; clue: string }>>({});
  const [frozen, setFrozen] = useState(false);
  const [lockCut, setLockCut] = useState(false);
  const [jackpot, setJackpot] = useState<CrateItem | null>(null);
  const [keep, setKeep] = useState<Record<number, boolean>>({});
  const [vanLeft, setVanLeft] = useState(VAN_SPACE);
  const [tally, setTally] = useState<Record<string, number>>({}); // profit per bidder today
  const [hype, setHype] = useState(0); // how heated this auction is, 0 to 100
  const [reads, setReads] = useState<Record<string, ReadKey> | null>(null);
  const [readUsed, setReadUsed] = useState(false);
  const [missed, setMissed] = useState(false); // a rival's container has been emptied: show how they did
  const [chant, setChant] = useState<{ id: number; n: 1 | 2 } | null>(null); // "Going once…" across the room
  const heat = (n: number) => setHype((h) => Math.min(100, h + n));
  const tokenRef = useRef("");
  const deadline = useRef<number | null>(null);
  const lastTick = useRef(99);
  const callStage = useRef(0);
  const highRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lots = useRef<Record<number, Promise<StartResp>>>({});
  const started = useRef(false);
  const leaving = useRef(0);
  const actions = useRef<{ runWar: () => void; settle: () => void; next: () => void; pull: () => void }>({ runWar: () => {}, settle: () => {}, next: () => {}, pull: () => {} });

  const box: ContainerType = CONTAINERS[data?.container ?? order[lotNo - 1]] ?? CONTAINERS.storage;
  const rivals = data?.rivals ?? [];
  const nameOf = (key: string) => (key === "player" ? "You" : rivals.find((r) => r.key === key)?.name ?? "A rival");
  const talking = beats.busy; // someone is still thinking or talking: the clock waits
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  // Fetch a container (the next one loads in the background while you bid on this one).
  function fetchLot(n: number) {
    if (!lots.current[n]) {
      const k = earlyKey(sessionId, seed, day);
      const ready = n === 1 && !daily ? early.get(k) : undefined; // already loading since the morning?
      early.delete(k);
      lots.current[n] = ready ?? post<StartResp>({ mode: "start", day, seed, history, player, sessionId, lot: n, daily });
      lots.current[n].catch(() => { delete lots.current[n]; });
    }
    return lots.current[n];
  }

  async function startLot(n: number) {
    timers.current.forEach(clearTimeout); timers.current = [];
    deadline.current = null; callStage.current = 0; lastTick.current = 99;
    beats.clear(); setHype(0); setReads(null); setReadUsed(false); setMissed(false); setChant(null);
    setLotNo(n); setPhase("loading"); setData(null); setResult(null); setGot({}); setFolded({}); setTaunt(null);
    setInspected({}); setFlashMode(false); setFlashes({}); setLockCut(false); setJackpot(null); setKeep({});
    setDoor(100); setHigh(0); setHighBy(""); setBusy(false);
    try {
      const r = await fetchLot(n);
      if (n < lotCount) fetchLot(n + 1).catch(() => {});
      tokenRef.current = r.stateToken;
      setData(r);
      setStep(r.step);
      setAi({ reasoning: "", trace: r.ai.trace, source: r.ai.source, model: r.ai.model, ms: r.ai.ms, error: r.ai.error, hidden: !demo });
      setPhase("door"); // pull it up! (it opens by itself if you wait)
      setCall({ roll: "Pull it up!", swing: "Swing it!", wheel: "Spin it!" }[doorKind(r.container)]);
      later(() => actions.current.pull(), scale(1600, speed));
    } catch {
      setPhase("error");
    }
  }

  // The door goes up: five seconds to look around before the bidding.
  function pullDoor() {
    if (phase !== "door" || !data) return;
    timers.current.forEach(clearTimeout); timers.current = [];
    setPhase("inspect");
    setDoor(0); buzz("tap");
    const kind = doorKind(data.container);
    if (kind === "roll") sfx.shutter(); else { sfx.stamp(); later(sfx.whoosh, kind === "wheel" ? 400 : 60); }
    const secs = scale(TIMING.inspect, speed) / 1000;
    setCall("Tap things!");
    say(`Lot ${lotNo}! Look around!`);
    const r = data.rivals[(lotNo - 1) % data.rivals.length];
    later(() => setTaunt({ who: r.key, id: lotNo, text: TAUNTS[r.key] ?? "It's mine." }), 900);
    setClockTotal(secs); setTimeLeft(secs);
    deadline.current = Date.now() + secs * 1000 + 600;
  }

  // Start (or restart) the bidding clock. Only ever called once nobody is talking.
  function armClock(leading = false) {
    const bidWindow = TIMING.round + (day === 1 && !daily ? TIMING.level1Extra : 0); // Level 1 gives new players longer
    const secs = scale(leading ? TIMING.roundLeading : bidWindow, speed) / 1000;
    callStage.current = 0; lastTick.current = 99; setChant(null);
    setClockTotal(secs); setTimeLeft(secs);
    deadline.current = Date.now() + secs * 1000;
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startLot(1);
    const t = timers.current;
    return () => { t.forEach(clearTimeout); if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inspection over: the rivals open with a short bidding war, one rival at a time.
  // Each one thinks, then speaks; nobody talks over anybody.
  function runWar() {
    if (!data) return;
    setPhase("war"); setFlashMode(false); setTaunt(null);
    sfx.gavel();
    setCall("Go!");
    say("Bidding starts now!");
    const steps: Beat[] = [{ kind: "wait", ms: TIMING.beforeWar }];
    // The opening is a quick flurry (the last two bids), so the player gets to bid sooner.
    data.war.slice(-2).forEach((w) => steps.push(
      { kind: "wait", ms: 300 },
      { kind: "do", run: () => { setHigh(w.bid); setHighBy(w.key); setBump((b) => b + 1); setCall(`${fmt(w.bid)}!`); sfx.rival(); buzz("tap"); heat(8); } },
      { kind: "say", who: w.key, text: "", amount: w.bid, hold: TIMING.rivalPaddle },
    ));
    steps.push({ kind: "do", run: () => {
      setHigh(data.high); setHighBy(data.highBy); setStep(data.step);
      setCall(ask(data.high + data.step));
      say(`Do I hear ${data.high + data.step}?`);
      setPhase("bidding");
      armClock();
    } });
    beats.push(...steps);
  }

  async function settle() {
    deadline.current = null;
    beats.clear();
    setBusy(true);
    try {
      const r = await post<SettleResp & { snipe?: { key: string; bid: number; line: string }; step: number; stateToken: string }>({ mode: "settle", stateToken: tokenRef.current, player, sessionId });
      if (r.snipe) {
        // Tiffany pounces as the hammer falls: the auction is back on.
        const sn = r.snipe;
        marks.current.push("sniped");
        tokenRef.current = r.stateToken;
        beats.push(
          { kind: "do", run: () => { setCall("SOLD… WAIT!"); say("Sold to, wait!"); sfx.whoosh(); } },
          { kind: "wait", ms: 700 },
          { kind: "do", run: () => { setHigh(sn.bid); setHighBy(sn.key); setStep(r.step); setBump((b) => b + 1); setReads(null); heat(25); setCall("Last second!"); sfx.rival(); } },
          { kind: "say", who: sn.key, text: "Surprise!", amount: sn.bid },
          { kind: "do", run: () => { setCall(ask(sn.bid + r.step)); say(`Do I hear ${sn.bid + r.step}?`); armClock(); } },
        );
        return;
      }
      const hammer = () => {
        setResult(r);
        if (daily && data?.daily) onDaily?.({ num: data.daily, won: r.won, score: r.won ? r.total - r.price : 0, dodged: !r.won && r.total <= r.price, marks: marks.current });
        setTally((t) => ({ ...t, [r.winner]: (t[r.winner] ?? 0) + r.total - r.price }));
        setHigh(r.price); setHighBy(r.winner);
        setPhase("sold");
        setFlashMode(false);
        setDoor(100); // the door slams down
        sfx.gavel(); buzz("sold");
        setCall(r.won ? "It's YOURS!" : `To ${nameOf(r.winner)}!`);
        say(r.won ? "Sold! To you!" : `Sold! To ${nameOf(r.winner)}!`);
        setAi((a) => (a ? { ...a, reasoning: r.reasoning, hidden: false } : a));
        if (!r.won) later(openDoor, scale(1100, speed));
      };
      // The rivals sometimes fight it up after you've stopped. Show that fight instead of a silent price jump.
      if (!r.won && r.price > highRef.current) {
        beats.push(
          { kind: "do", run: () => { setCall("A late bid!"); say("Wait! A late bid!"); sfx.rival(); } },
          ...(r.runnerUp ? [
            { kind: "wait", ms: 250 },
            { kind: "do", run: () => { setHigh(r.runnerUp!.bid); setHighBy(r.runnerUp!.key); setBump((b) => b + 1); setCall(`${fmt(r.runnerUp!.bid)}!`); sfx.rival(); } },
            { kind: "say", who: r.runnerUp.key, text: "", amount: r.runnerUp.bid, hold: TIMING.rivalPaddle },
          ] as Beat[] : []),
          { kind: "wait", ms: 250 },
          { kind: "do", run: () => { setHigh(r.price); setHighBy(r.winner); setBump((b) => b + 1); setCall(`${fmt(r.price)}!`); sfx.rival(); } },
          { kind: "say", who: r.winner, text: "", amount: r.price, hold: TIMING.rivalPaddle },
          { kind: "do", run: hammer },
        );
      } else hammer();
    } catch {
      setPhase("error");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { actions.current = { runWar, settle, next, pull: pullDoor }; highRef.current = high; });

  // Seen enough? Skip the rest of the 5-second look.
  function skip() {
    if (phase !== "inspect") return;
    deadline.current = null;
    runWar();
  }

  // One clock for both the inspection and the bidding.
  useEffect(() => {
    if (phase !== "inspect" && phase !== "bidding") return;
    const id = setInterval(() => {
      if (deadline.current == null) return;
      const left = Math.max(0, (deadline.current - Date.now()) / 1000);
      setTimeLeft(left);
      const whole = Math.ceil(left);
      if (whole !== lastTick.current && whole <= 3 && whole > 0) sfx.tick();
      lastTick.current = whole;
      if (phase === "bidding") {
        const once = scale(TIMING.goingOnce, speed) / 1000, twice = scale(TIMING.goingTwice, speed) / 1000;
        const stage = left > once ? 0 : left > twice ? 1 : left > 0 ? 2 : 3;
        if (stage !== callStage.current && stage < 3) {
          callStage.current = stage;
          const h = fmt(highRef.current);
          if (stage === 1) { setCall(`${h} once…`); say("Going once!"); setChant({ id: Date.now(), n: 1 }); }
          if (stage === 2) { setCall(`${h} twice…`); say("Going twice!"); setChant({ id: Date.now(), n: 2 }); }
        }
      }
      if (left <= 0) {
        deadline.current = null;
        if (phase === "inspect") actions.current.runWar(); else actions.current.settle();
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, speed]);

  // Tap anything: things in the open show their price, sealed boxes just rattle.
  function touch(i: number) {
    if (!data) return;
    if (flashMode && !data.slots[i].visible) { shine(i); return; }
    if (phase !== "inspect" && phase !== "war" && phase !== "bidding") return;
    buzz("tap");
    if (data.slots[i].visible) { if (!inspected[i]) { setInspected((m) => ({ ...m, [i]: true })); sfx.pop(); } }
    else { setKnock({ i, id: Date.now() }); sfx.knock(); }
  }

  async function shine(i: number) {
    if (!flashMode || busy || flashes[i]) return;
    setFlashMode(false);
    setBusy(true);
    try {
      const r = await post<{ index: number; glimpse: string; clue: string; stateToken: string }>({ mode: "flash", stateToken: tokenRef.current, index: i });
      tokenRef.current = r.stateToken;
      setFlashes((f) => ({ ...f, [r.index]: { glimpse: r.glimpse, clue: r.clue } }));
      sfx.pop();
    } catch { /* the torch flickered out */ }
    finally { setBusy(false); }
  }

  function spend(k: PowerKey) {
    if ((phase !== "bidding" && phase !== "inspect") || busy) return;
    if (k === "freeze") {
      if (phase !== "bidding" || !deadline.current || !spendPower("freeze")) return;
      deadline.current += 5000;
      callStage.current = 0;
      setFrozen(true); sfx.whoosh();
      later(() => setFrozen(false), 1500);
    }
    if (k === "read") {
      if (phase !== "bidding" || talking || readUsed || !spendPower("read")) return;
      setReadUsed(true); readRoom();
    }
    if (k === "flash") {
      if (flashMode || Object.keys(flashes).length >= 2 || !spendPower("flash")) return;
      setFlashMode(true); sfx.tap();
    }
  }

  async function readRoom() {
    deadline.current = null; // take your time reading: the clock restarts afterwards
    setBusy(true); beats.clear(); sfx.whoosh();
    try {
      const r = await post<{ reads: Record<string, ReadKey>; stateToken: string }>({ mode: "read", stateToken: tokenRef.current });
      tokenRef.current = r.stateToken;
      setReads(r.reads);
      setCall(Object.values(r.reads).includes("bluffing") ? "A bluffer!" : "I see…");
    } catch { setCall("Poker faces."); }
    beats.push({ kind: "wait", ms: 1900 }, { kind: "do", run: () => { armClock(); setBusy(false); } });
  }

  async function bid(amount: number) {
    if (busy || beats.busy || phase !== "bidding" || highBy === "player" || amount > cash) return;
    deadline.current = null; // pause the clock while rivals think
    setBusy(true);
    sfx.bid(); buzz("bid"); setBidOnce(true); setChant(null);
    setHigh(amount); setHighBy("player"); setBump((b) => b + 1);
    setCall(amount - high >= step * 4 ? "WOW!" : `${fmt(amount)}!`);
    heat(10 + Math.min(20, ((amount - high) / step) * 2)); setReads(null);
    beats.push({ kind: "say", who: "player", text: "", amount, hold: TIMING.playerBubble });
    try {
      const r = await post<{ high: number; highBy: string; step: number; rival: { key: string; bid: number; line: string } | null; folded: { key: string; line: string }[]; rattled: { key: string; line: string }[]; stateToken: string }>({ mode: "bid", stateToken: tokenRef.current, amount });
      tokenRef.current = r.stateToken;
      marks.current.push(r.rival ? "outbid" : "held");
      const steps: Beat[] = [];
      // A big jump rattles the nervous ones.
      r.rattled.filter((x) => !folded[x.key] && !r.folded.some((f) => f.key === x.key))
        .forEach((x) => steps.push({ kind: "say", who: x.key, text: x.line }));
      // Anyone dropping out says so, one at a time.
      r.folded.filter((f) => !folded[f.key]).forEach((f) => steps.push(
        { kind: "do", run: () => setFolded((old) => ({ ...old, [f.key]: true })) },
        { kind: "say", who: f.key, text: f.line },
      ));
      // A rival answering: a visible "thinking…" beat first, then the bid.
      if (r.rival) {
        const rv = r.rival;
        steps.push(
          { kind: "think", who: rv.key },
          { kind: "do", run: () => { setHigh(rv.bid); setHighBy(rv.key); setBump((b) => b + 1); sfx.rival(); heat(12); setFolded((o) => ({ ...o, [rv.key]: false })); buzz("tap"); setCall(`${fmt(rv.bid)}!`); } },
          { kind: "say", who: rv.key, text: "", amount: rv.bid, hold: TIMING.rivalPaddle },
        );
      }
      steps.push({ kind: "do", run: () => {
        setHigh(r.high); setHighBy(r.highBy); setStep(r.step);
        setCall(r.highBy === "player" ? "Anyone else?" : ask(r.high + r.step));
        say(r.highBy === "player" ? `${r.high}! Anyone else?` : `${r.high}! Do I hear ${r.high + r.step}?`);
        armClock(r.highBy === "player"); // the clock only restarts once everyone has finished talking
        setBusy(false);
      } });
      beats.push(...steps);
    } catch {
      beats.push({ kind: "do", run: () => { armClock(); setBusy(false); } });
    }
  }

  function openDoor() {
    setLockCut(true);
    sfx.whoosh();
    later(() => { setDoor(0); setPhase("open"); }, 700);
  }

  // Opening. Your container: smash the boxes yourself, in any order. A rival's: it empties by itself.
  function takeOut(i: number) {
    if (!result || phase !== "open" || got[i] !== undefined) return;
    const it = result.items[i];
    setGot((g) => (g[i] !== undefined ? g : { ...g, [i]: Object.keys(g).length }));
    buzz(it.jackpot ? "win" : "tap");
    if (it.jackpot) { sfx.win(); setJackpot(it); later(() => setJackpot(null), 2100); } else if (it.junk) sfx.knock(); else sfx.rarity(rarityFor(it.trueValue));
  }
  function takeAll() { result?.items.forEach((_, i) => later(() => takeRef.current(i), i * 110)); }
  const takeRef = useRef(takeOut);
  useEffect(() => { takeRef.current = takeOut; });
  useEffect(() => {
    if (phase !== "open" || !result) return;
    if (shown >= result.items.length) {
      if (!result.won) { const t = setTimeout(() => { setMissed(true); (result.total > result.price ? sfx.lose : sfx.win)(); }, 900); return () => clearTimeout(t); }
      const t = setTimeout(() => { (result.total >= result.price ? sfx.win : sfx.lose)(); setPhase("reel"); }, 1300);
      return () => clearTimeout(t);
    }
    if (result.won) return;
    const nth = result.items.findIndex((_, i) => got[i] === undefined);
    const t = setTimeout(() => takeRef.current(nth), shown === 0 ? 900 : Math.min(scale(TIMING.revealItem, speed), 2600 / result.items.length));
    return () => clearTimeout(t);
  }, [phase, result, shown, got, speed]);
  // Their result has been seen: straight on to the next one.
  useEffect(() => {
    if (!missed || daily) return;
    const t = setTimeout(() => actions.current.next(), scale(2200, speed));
    return () => clearTimeout(t);
  }, [missed, daily, speed]);

  // Pick what goes in the van; everything else sells at the yard.
  const keptIdx = Object.keys(keep).filter((k) => keep[Number(k)]).map(Number);
  const yardCash = result ? result.items.reduce((s, it, i) => s + (keptIdx.includes(i) ? 0 : Math.round(it.trueValue * YARD_RATE)), 0) : 0;
  function toggleKeep(i: number) {
    if (!result) return;
    const it = result.items[i];
    if (it.junk || !it.itemToken) return;
    if (!keep[i] && keptIdx.length >= vanLeft) { sfx.buzzer(); return; }
    sfx.tap();
    // Counted again here, so two very quick taps can't overfill the van.
    setKeep((k) => (!k[i] && Object.values(k).filter(Boolean).length >= vanLeft ? k : { ...k, [i]: !k[i] }));
  }
  function next() {
    if (leaving.current === lotNo) return; // two quick taps count once
    leaving.current = lotNo;
    if (daily) { onDone(); return; }
    if (result?.won) {
      const kept = keptIdx.map((i) => result.items[i]);
      onLot({ won: true, price: result.price, kept, yardCash, profit: result.total - result.price });
      setVanLeft((v) => v - kept.length);
      if (yardCash > 0) sfx.coin();
    }
    if (lotNo < lotCount) startLot(lotNo + 1); else { setJackpot(null); setMissed(false); setPhase("standings"); sfx.whoosh(); }
  }

  useEffect(() => { setMusicHeat(phase === "bidding" || phase === "war" ? hype : 0); }, [phase, hype]);
  useEffect(() => () => setMusicHeat(0), []);


  const moodFor = (key: string): Mood => {
    if (phase === "open" || phase === "sold") return result?.winner === key ? "happy" : "annoyed";
    if (folded[key]) return "annoyed";
    if (highBy === key) return "smug";
    if (beats.stage?.thinking && beats.stage.who === key) return "thinking";
    if (highBy === "player") return key === "rose" || key === "cordelia" ? "angry" : "neutral";
    return "neutral";
  };

  const canBid = phase === "bidding" && !busy && !talking && highBy !== "player" && cash >= high + step;
  const bidding = phase === "inspect" || phase === "war" || phase === "bidding";
  const purse = cash - (result?.won && phase !== "standings" ? result.price : 0); // the money leaves your hand as the hammer falls

  if (phase === "error") {
    return (
      <Overlay>
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="text-7xl">📦</div>
          <p className="on-scene text-lg">This container got stuck.</p>
          <Round icon="➡️" label={lotNo < lotCount ? "Next container" : "Carry on"} tone="green" size={92} onClick={() => (lotNo < lotCount ? startLot(lotNo + 1) : onDone())} />
        </div>
      </Overlay>
    );
  }

  if (phase === "standings") return <Podium rivals={rivals} tally={tally} onDone={onDone} />;
  if (phase === "van" && result) {
    return <Van items={result.items} keptIdx={keptIdx} vanLeft={vanLeft} yardCash={yardCash} onToggle={toggleKeep} onDone={next} last={lotNo >= lotCount} />;
  }

  // A legendary find or a huge profit earns a picture to show your friends.
  const bestFind = result?.won ? [...result.items].sort((a, b) => b.trueValue - a.trueValue)[0] : undefined;
  const gain = result ? result.total - result.price : 0;
  const legendary = !!bestFind && (bestFind.jackpot || rarityFor(bestFind.trueValue) === "legendary");
  const brag: ShareData | null = bestFind && (legendary || gain >= BIG_WIN) ? {
    kicker: legendary ? "Legendary find!" : "Huge profit!", good: gain >= 0 || legendary, player,
    headline: gain >= BIG_WIN || !legendary ? `+${fmt(gain)}` : fmt(bestFind.trueValue), caption: gain >= BIG_WIN || !legendary ? `I paid ${fmt(result!.price)}. It was worth ${fmt(result!.total)}!` : "That's what it's worth!",
    item: { emoji: bestFind.emoji, name: bestFind.name, value: bestFind.trueValue },
    text: `I found ${/^[aeiou]/i.test(bestFind.name) ? "an" : "a"} ${bestFind.name} worth ${fmt(bestFind.trueValue)} in a storage crate${gain >= BIG_WIN ? ` and made ${fmt(gain)} profit` : ""}! 🔨\nPlay Haggle House: ${typeof window === "undefined" ? "" : window.location.origin}`,
  } : null;

  const slots = data?.slots ?? [];
  const powerOff: Partial<Record<PowerKey, boolean>> = {
    flash: !(phase === "inspect" || phase === "bidding") || flashMode || Object.keys(flashes).length >= 2 || slots.every((s, i) => s.visible || flashes[i]),
    freeze: phase !== "bidding", read: phase !== "bidding" || readUsed,
  };
  const seen = Math.round(slots.reduce((t, x, i) => t + (x.visible && inspected[i] ? (x.low! + x.high!) / 2 : 0), 0) / 10) * 10, sealed = slots.filter((x) => !x.visible).length;
  const worth = result ? result.items.reduce((t, it, i) => t + (got[i] !== undefined ? it.trueValue : 0), 0) : 0;

  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Auction" className={phase === "sold" ? "[&>div]:animate-slam" : ""}>
        {(c) => (
          <>
            <Scene c={c} box={box} slots={slots} phase={phase} door={door} onPull={() => actions.current.pull()} inspected={inspected} knock={knock} onTouch={touch}
              flashes={flashes} flashMode={flashMode} items={phase === "open" || phase === "reel" ? result?.items ?? null : null} got={got} onTake={takeOut} mine={!!result?.won}
              canCut={phase === "sold" && !!result?.won && !lockCut} cut={lockCut} onCut={openDoor} kick={bidding ? bump : 0} plate={daily ? box.plate : `${box.plate} ${lotNo}`} heat={bidding ? hype : 0} />

            {/* Who's here */}
            {phase !== "open" && phase !== "reel" && rivals.length > 0 && (
              <Crowd x={railX(c)} bottom={railBottom(c)} size={railSize(c)}
                people={rivals.map((r) => {
                  const st = beats.stage?.who === r.key ? beats.stage : null;
                  const leads = phase === "sold" ? result?.winner === r.key : highBy === r.key;
                  return {
                    key: r.key, look: r.look, name: r.name, mood: moodFor(r.key), leading: leads && high > 0, price: high,
                    act: (st ? (st.thinking ? "think" : st.amount ? "bid" : "idle") : "idle") as Act,
                    out: bidding && !!folded[r.key],
                    emote: st && !st.thinking && bidding ? { id: st.id, icon: (st.amount ? EMOTES[r.key]?.bid : EMOTES[r.key]?.fold) ?? "😤" } : undefined,
                    say: st?.text && bidding ? { id: st.id, text: st.text } : taunt?.who === r.key && phase === "inspect" ? { id: taunt.id, text: taunt.text } : undefined,
                    read: bidding && reads?.[r.key] && !st ? READS[reads[r.key]] : undefined,
                  };
                })} />
            )}

            {/* The crown shows who is winning. "Going once…" slams across the room. */}
            {(phase === "war" || phase === "bidding") && high > 0 && <LeaderCrown c={c} at={highBy === "player" ? "player" : rivals.findIndex((r) => r.key === highBy)} />}
            {phase === "bidding" && chant && (
              <p key={chant.id} aria-hidden className={`chant ${chant.n === 2 ? "chant-2" : ""}`} style={{ top: c.tall ? Math.max(150 + c.top, c.H * 0.25) : c.H * 0.3 }}><span>🔨</span>{chant.n === 1 ? "Going once…" : "Going twice…"}</p>
            )}

            {/* Top: which container, the auctioneer, the price */}
            <div className="absolute z-[90] flex items-center gap-2" style={{ left: 10 + c.left, top: 8 + c.top }}>
              <span className="lots" aria-label={daily ? `Daily crate ${data?.daily ?? ""}` : `Container ${lotNo} of ${LOTS}`}>{daily ? `📅 ${data?.daily ?? ""}` : order.map((k, i) => <i key={k} className={i + 1 < lotNo ? "done" : i + 1 === lotNo ? "now" : ""} />)}</span>
            </div>
            <div className="absolute z-[90] flex items-center gap-2" style={{ right: 10 + c.right, top: 8 + c.top }}>
              <Purse value={purse} />
              {ai && !daily && <Round icon="🧠" label="How the AI decided" tone="dark" size={38} onClick={() => { sfx.tap(); setBrain(true); }} />}
              <Round icon={muted ? "🔇" : "🔊"} label={muted ? "Sound on" : "Mute"} tone="dark" size={38} onClick={onMute} />
            </div>
            {(bidding || phase === "loading" || phase === "door" || phase === "sold") && (
              <>
                <div className="caller" style={{ left: c.left - 4, top: 50 + c.top }}><Face k="auctioneer" mood="neutral" badged={false} size={c.tall ? 98 : 104} className={phase === "sold" ? "animate-slam" : phase === "bidding" ? "animate-bob" : ""} /></div>
                {call && phase !== "loading" && <p key={call} aria-live="polite" className="bubble bubble-left absolute z-[88] text-[20px] leading-tight !font-display animate-pop" style={{ left: 102 + c.left, top: 64 + c.top, maxWidth: c.tall ? c.W - 102 - 148 : 200 }}>{call}</p>}
              </>
            )}
            {phase !== "loading" && phase !== "door" && !(phase === "open" || phase === "reel") && (
              <div className={`hang-sign ${highBy === "player" && phase !== "inspect" ? "hang-mine" : ""} ${phase === "bidding" && !busy && !talking && timeLeft < 2.2 ? "animate-throb" : ""}`} style={c.tall ? { right: 12 + c.right, top: 54 + c.top } : { left: c.W / 2 - 66, top: 22 + c.top }}>
                {frozen && <span className="absolute -left-4 -top-3 text-4xl animate-pop">🧊</span>}
                <b key={phase === "inspect" ? "look" : high} className="animate-price" style={{ fontSize: high >= 10000 ? 36 : 44 }}>{phase === "inspect" ? Math.ceil(timeLeft) : high ? fmt(high) : "–"}</b>
                <i><i style={{ transform: `scaleX(${(phase === "inspect" || phase === "bidding") && clockTotal ? Math.max(0, Math.min(1, timeLeft / clockTotal)) : 0})`, background: busy || talking ? "#8f745a" : timeLeft < 2.2 ? "#ff5a45" : "#b6f08a" }} /></i>
              </div>
            )}

            {/* What you've seen so far, next to what it costs. Red means you're gambling on the sealed boxes. */}
            {bidding && seen > 0 && (
              <p key={seen} className={`seen-tag animate-pop ${high > seen ? "seen-over" : ""}`} style={c.tall ? { right: 14 + c.right, top: 136 + c.top } : { right: c.W / 2 + 80, top: 20 + c.top }} aria-label={`Things you can see are worth about ${fmt(seen)}, plus ${sealed} sealed boxes`}>🏷️ {fmt(seen)}{sealed > 0 && <b>+{sealed}?</b>}</p>
            )}

            {/* Your hands: leave, tools, paddle */}
            {bidding && (
              <div className={`absolute inset-x-0 z-[80] pointer-events-none [&>*]:pointer-events-auto ${c.tall ? "ledge" : ""}`} style={{ bottom: 0, height: 124 + c.bottom }}>
                <div className={`absolute flex items-center ${c.tall ? "gap-[7px]" : "gap-3"}`} style={{ left: 11 + c.left, bottom: 22 + c.bottom }}>
                  <Round icon={phase === "inspect" ? "⏩" : "✋"} label={phase === "inspect" ? "Skip the look" : "Drop out"} tone="red" size={70}
                    disabled={phase === "inspect" ? false : phase !== "bidding" || busy || talking || highBy === "player"} onClick={() => { sfx.tap(); if (phase === "inspect") skip(); else settle(); }}>
                    <span className="round-word">{phase === "inspect" ? "Go" : "Out"}</span>
                  </Round>
                  {(["flash", "freeze", "read"] as PowerKey[]).map((k) => (
                    <Round key={k} icon={POWER_INFO[k].icon} label={`${POWER_INFO[k].name}: ${POWER_INFO[k].what}`} tone="dark" size={c.tall ? 48 : 56} count={powers[k]} disabled={busy || talking || phase === "war" || powers[k] <= 0 || powerOff[k]} onClick={() => spend(k)} />
                  ))}
                </div>
                <div className="absolute" style={{ right: 8 + c.right, bottom: 4 + c.bottom }}>
                  <BidPaddle high={high} step={step} cash={cash} left={timeLeft} total={clockTotal} scale={c.s} hint={!bidOnce} onBid={bid}
                    state={canBid ? "go" : phase === "bidding" && highBy === "player" ? "winning" : phase === "bidding" && cash < high + step ? "poor" : "wait"} />
                </div>
              </div>
            )}
            {/* Your bid flies to the price sign */}
            {bidding && highBy === "player" && (
              <motion.span key={`mine${bump}`} aria-hidden className="rival-paddle !bg-none !bg-lime-200 !absolute left-0 top-0 w-max z-[95] pointer-events-none" initial={{ x: c.W - 120, y: c.H - 150, scale: 1.3, rotate: -30, opacity: 1 }}
                animate={{ x: c.tall ? c.W - 120 : c.W / 2 - 40, y: 80, scale: [1.3, 1.9, 1], rotate: 360, opacity: [1, 1, 0] }} transition={{ duration: 0.5, ease: "easeIn" }}>{fmt(high)}</motion.span>
            )}
            {bidding && <HypeEdges level={hype} beating={(phase === "bidding" || phase === "inspect") && !frozen} />}
            {flashMode && <p className="cue" style={{ top: c.H * 0.36 }}>🔦 Pick a box</p>}
            {/* Mounts each time the paddle wakes up, so the flash plays once per turn */}
            {canBid && !flashMode && <TurnCue top={c.tall ? c.H * 0.4 : c.H * 0.34} />}
            {bidding && Object.keys(flashes).length > 0 && (
              <div className="absolute z-[70] flex flex-col gap-1" style={{ left: 12 + c.left, top: 156 + c.top, maxWidth: 190 }}>
                {Object.entries(flashes).map(([i, f]) => <p key={i} className="scrap animate-pop">🔦 {f.glimpse}</p>)}
              </div>
            )}

            {phase === "sold" && <div className="absolute inset-0 z-[85] flex items-center justify-center pointer-events-none" style={{ paddingBottom: c.H * 0.3 }}><span className="stamp text-amber-300 border-amber-300 bg-black/60 !text-[76px] !px-6 !border-[6px]">SOLD!</span></div>}

            {/* Emptying it: is it worth what was paid? */}
            {result && (phase === "open" || phase === "reel") && !missed && (
              <WorthBar c={c} paid={result.price} worth={worth} who={result.won ? null : rivals.find((r) => r.key === result.winner) ?? null} />
            )}
            {phase === "open" && result?.won && shown > 0 && shown < result.items.length && (
              <Round icon="⏩" label="Pull everything out" tone="cream" size={58} className="!absolute z-[90]" style={{ right: 12 + c.right, bottom: 118 + c.bottom }} onClick={() => { sfx.tap(); takeAll(); }} />
            )}
            {jackpot && (phase === "open" || phase === "reel") && !missed && <Jackpot c={c} item={jackpot} mine={!!result?.won} />}

            {/* The verdict */}
            {phase === "reel" && result && (
              <div className="absolute inset-0 z-[120] flex flex-col items-center justify-center gap-5 bg-stone-950/55 animate-fade">
                {gain >= 0 && <span className="relative"><Burst n={22} spread={230} drop={420} size={34} /></span>}
                <motion.div initial={{ y: -420, rotate: -4 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 190, damping: 14 }}><ProfitReel paid={result.price} worth={result.total} /></motion.div>
                <div className="flex items-center gap-4">
                  {brag && !daily && <Round icon="📸" label="Share this win" tone="gold" size={76} onClick={() => { sfx.tap(); onShare(brag); }} />}
                  <Round icon={daily ? "🏁" : "🚐"} label="Continue" tone="green" size={104} className="animate-bob" onClick={() => { sfx.tap(); if (daily) onDone(); else setPhase("van"); }} />
                </div>
              </div>
            )}
            {phase === "open" && result && !result.won && missed && (
              <div className="absolute inset-0 z-[120] flex flex-col items-center justify-center gap-1 bg-stone-950/60 animate-fade">
                <span className="relative"><Burst icon={gain > 0 ? "💵" : "💸"} n={16} spread={180} drop={320} size={30} /></span>
                <motion.div animate={gain > 0 ? { y: [0, -26, 0, -14, 0] } : { rotate: [0, -7, 7, -5, 0], y: [0, 10] }} transition={{ duration: 0.8, repeat: gain > 0 ? Infinity : 0, repeatDelay: 0.5 }}><Face k={rivals.find((r) => r.key === result.winner)?.look ?? "rose"} mood={gain > 0 ? "happy" : "annoyed"} badged={false} size={210} /></motion.div>
                <p className={`big-num ${gain > 0 ? "text-rose-300" : "text-lime-300"}`}><CountUp value={gain} sign ms={900} /></p>
                <p className="on-scene font-display !font-normal text-[26px]">{gain > 0 ? `${nameOf(result.winner)} got rich` : "Lucky escape!"}</p>
                <Round icon={daily ? "🏁" : "➡️"} label={lotNo < lotCount ? "Next container" : "Today's results"} tone="green" size={92} className="mt-4" onClick={() => { sfx.tap(); next(); }} />
              </div>
            )}

            {brain && ai && (
              <div className="absolute inset-0 z-[200] flex items-center justify-center bg-stone-950/75 p-4 animate-fade" onClick={() => setBrain(false)}>
                <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>{renderThinking("Auctioneer AI set the rivals", ai)}<div className="mt-3 flex justify-center"><Round icon="✓" label="Close" tone="green" size={64} onClick={() => setBrain(false)} /></div></div>
              </div>
            )}
          </>
        )}
      </Screen>
    </MotionConfig>
  );
}

// Where the rival bidders stand.
const railX = (c: Canvas) => (c.tall ? [0.15, 0.42, 0.69].map((k) => k * c.W) : [0, 1, 2].map((k) => c.W / 2 - 66 + k * 108));
const railBottom = (c: Canvas) => (c.tall ? 124 + c.bottom : c.bottom);
const railSize = (c: Canvas) => (c.tall ? 108 : 104);

// THE CROWN sits on whoever is winning. When the lead changes it flies across the room,
// and when you take the lead it lands in your paddle.
function LeaderCrown({ c, at }: { c: Canvas; at: number | "player" }) {
  if (at === -1) return null;
  const mine = at === "player";
  const x = mine ? c.W - c.right - 84 : railX(c)[at] - 14, y = mine ? c.H - c.bottom - 104 : c.H - railBottom(c) - railSize(c) + 4;
  return (
    <motion.span aria-hidden className="absolute left-0 top-0 z-[86] text-[44px] leading-none pointer-events-none" style={{ filter: "drop-shadow(0 4px 5px rgba(0,0,0,0.65))" }} initial={{ x: x - 22, y: y - 150, scale: 0.4, opacity: 0, rotate: -60 }}
      animate={{ x: x - 22, y: y - 22, scale: mine ? 0.5 : 1, opacity: mine ? 0 : 1, rotate: mine ? 40 : -8 }} transition={{ type: "spring", stiffness: 210, damping: 17 }}>👑</motion.span>
  );
}

// THE ROOM: you stand in the doorway of a packed container and everything in it can be touched.
function Scene({ c, box, slots, phase, door, onPull, inspected, knock, onTouch, flashes, flashMode, items, got, onTake, mine, canCut, cut, onCut, kick, plate, heat }: {
  c: Canvas; box: ContainerType; slots: Slot[]; phase: string; door: number; onPull: () => void; inspected: Record<number, boolean>; knock: { i: number; id: number } | null; onTouch: (i: number) => void;
  flashes: Record<number, { glimpse: string; clue: string }>; flashMode: boolean; items: CrateItem[] | null; got: Record<number, number>; onTake: (i: number) => void; mine: boolean;
  canCut: boolean; cut: boolean; onCut: () => void; kick: number; plate: string; heat: number;
}) {
  const [lift, setLift] = useState(0); // how far your finger has pulled the door, in %
  const [shake, setShake] = useState(0);
  const open = !!items;
  const back = slots.map((_, i) => i).filter((i) => !slots[i].visible);
  const front = slots.map((_, i) => i).filter((i) => slots[i].visible);
  // The front edge of the container's floor, and the exact spot of everything that stands in it
  const floor = c.H - c.bottom - (c.tall ? 234 : 116), stage = stageFor(c, box.key, floor);
  const spots = spotsFor(stage, front.map((i) => ({ i, emoji: slots[i].emoji! })), back);
  const spotOf = (i: number) => { const q = spots[i]; return { x: stage.x + q.x * stage.z, y: stage.y + q.y * stage.z, k: q.k * stage.z, n: q.n }; };

  // Sweep: drag a finger across the pile and everything it passes comes out
  const sweep = useCallback((e: React.PointerEvent) => {
    if (!open || !mine || !(e.buttons & 1 || e.pointerType === "touch")) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-take]");
    if (el) onTake(Number(el.getAttribute("data-take")));
  }, [open, mine, onTake]);

  // Roll it up, swing it open, or spin the vault wheel: it follows your finger.
  const kind = doorKind(box.key), notch = useRef(0);
  const far = (dx: number, dy: number) => (kind === "roll" ? -dy : Math.hypot(dx, dy));
  const doorFinger = useFinger(c.s, {
    move: (dx, dy) => {
      if (phase !== "door") return;
      const n = Math.max(0, Math.min(90, kind === "roll" ? (far(dx, dy) / c.H) * 150 : far(dx, dy) / 2));
      setLift(n);
      if (kind !== "roll" && Math.floor(n / 9) !== notch.current) { notch.current = Math.floor(n / 9); sfx.tick(); }
    },
    end: (dx, dy, quick) => {
      if (canCut) { onCut(); return; }
      if (phase === "door" && (quick || far(dx, dy) > 40)) onPull(); else if (phase === "door") { setShake((n) => n + 1); sfx.knock(); }
      setLift(0);
    },
    cancel: () => setLift(0),
  });
  const wide = phase === "door" ? (kind === "wheel" ? 0 : (lift / 100) * (kind === "swing" ? 0.5 : 1)) : 1 - door / 100;
  const firstLook = front.find((i) => !inspected[i]);
  const firstTake = items ? slots.findIndex((_, i) => got[i] === undefined) : -1;
  const handAt = phase === "inspect" && !Object.keys(inspected).length ? firstLook : open && mine && !Object.keys(got).length ? firstTake : undefined;

  return (
    <div className="absolute inset-0 overflow-hidden" onPointerMove={sweep}>
      {/* The camera creeps in as the bidding heats up */}
      <div className="absolute inset-0 transition-transform duration-1000 ease-out" style={{ transform: `scale(${1 + heat * 0.0006})`, transformOrigin: `50% ${(floor / c.H) * 100}%` }}>
        <StorageRoom stage={stage} />
        <RoomLight stage={stage} />
        <div className="absolute inset-x-0 bottom-0" style={{ height: c.H - floor + 6, background: "linear-gradient(0deg, rgba(10,5,2,0.92) 30%, transparent)" }} />
        {kick > 0 && !open && <i key={kick} aria-hidden className="bid-flash" />}

        <div className="absolute inset-0" aria-hidden={door >= 100}>
          {[...back, ...front].map((i) => {
            const s = slots[i], spot = spotOf(i), item = items?.[i], hit = s.visible ? null : stage.room.shut[spot.n].hit.map((q) => q * stage.z);
            const g = s.visible ? goodsSize(s.emoji!, spot.k) : { w: hit![2], h: hit![3] };
            if (item && got[i] !== undefined) {
              const r = rarityFor(item.trueValue), x = (spot.x / c.W) * 100, size = Math.max(84, g.w);
              return (
                <div key={i} className="absolute pointer-events-none flex items-end justify-center" style={{ left: spot.x - size / 2, top: spot.y - size, width: size, height: size, zIndex: 900 + got[i] }}>
                  {!s.visible && <Splinters />}
                  {item.junk ? <Burst icon="dust" n={6} spread={66} drop={-30} size={40} /> : <Burst n={r === "common" ? 7 : r === "rare" ? 12 : 18} spread={r === "common" ? 90 : 130} drop={200} size={r === "common" ? 20 : 26} />}
                  <motion.div className="relative isolate" initial={{ scale: 0.5, y: 0 }} animate={item.junk ? { scale: [0.5, 1.1, 1, 0.7], y: [0, -26, -10, 60], rotate: [0, -8, 8, 60], opacity: [1, 1, 1, 0] } : { scale: [0.5, 1.5, 1.4, 0.3], y: [0, -54, -50, 190], opacity: [1, 1, 1, 0] }} transition={{ duration: item.junk ? 1 : 1.35, times: [0, 0.16, 0.72, 1] }}>
                    {!item.junk && <RarityGlow rarity={r} />}
                    <Thing emoji={item.emoji} perMetre={Math.max(spot.k, 130)} shadow={false} className="goods" />
                  </motion.div>
                  <span className={`loot-pop ${item.junk ? "loot-junk" : ""} ${x < 32 ? "loot-l" : x > 68 ? "loot-r" : ""}`} style={x < 32 ? { left: Math.max(0, 18 - spot.x + size / 2) } : x > 68 ? { right: Math.max(0, 18 - (c.W - spot.x) + size / 2) } : undefined}>{item.junk ? "junk" : <><small>{item.name}</small>{fmt(item.trueValue)}</>}</span>
                </div>
              );
            }
            const lit = !!flashes[i], seen = !!inspected[i], tag = !open && s.visible && seen;
            const at: CSSProperties = hit ? { left: stage.x + hit[0], top: stage.y + hit[1], width: hit[2], height: hit[3] } : { left: spot.x - g.w / 2, top: spot.y - g.h, width: g.w, height: g.h };
            return (
              <button key={i} type="button" data-take={open && mine ? i : undefined} onClick={() => (open ? mine && onTake(i) : onTouch(i))}
                aria-label={open ? `Open ${s.visible ? s.name : `box ${i + 1}`}` : s.visible ? `Check the ${s.name}` : `Sealed box ${i + 1}`}
                className={`thing absolute ${flashMode && !s.visible && !lit ? "thing-lit" : ""} ${open && mine ? "thing-ready" : ""}`} style={{ ...at, zIndex: Math.round(spot.y), animationDelay: `${(i % 5) * 0.17}s` }}>
                <i aria-hidden className="absolute -inset-2" />
                {s.visible
                  ? <Thing key={knock?.i === i ? knock.id : "still"} emoji={s.emoji!} perMetre={spot.k} className={`goods ${knock?.i === i ? "animate-knock" : tag ? "animate-boing" : ""}`} />
                  : <span key={knock?.i === i ? knock.id : "still"} className={`absolute inset-0 origin-bottom ${knock?.i === i ? "animate-knock" : !open && !lit ? "animate-rattle" : ""}`} style={{ animationDelay: knock?.i === i ? undefined : `${(i % 6) * 0.8}s` }}><SealedBox stage={stage} n={spot.n} lit={lit} /></span>}
                {!open && s.visible && !seen && phase === "inspect" && <i aria-hidden className="glint" style={{ animationDelay: `${(i % 5) * 0.35}s` }} />}
                {!open && lit && <span aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display text-[30px] drop-shadow-[0_2px_3px_#000] text-white">💡</span>}
                {handAt === i && <Hand style={{ left: "50%", top: "45%" }} />}
              </button>
            );
          })}
          {/* Price tags hang in front of everything, so none is ever hidden */}
          {!open && front.filter((i) => inspected[i]).map((i) => {
            const s = slots[i], spot = spotOf(i);
            return <span key={`tag${i}`} className="absolute pointer-events-none" style={{ left: Math.min(c.W - 46, Math.max(46, spot.x)) - 40, width: 80, top: spot.y - (spot.n > 3 ? 36 : 16), height: 24, zIndex: 880 }}><span className="loot-tag loot-tag-on !top-auto !bottom-0 !text-[15px] !leading-[21px]">{s.high! <= 50 ? `~${fmt(s.low!)}` : `${fmt(s.low!)}–${fmt(s.high!)}`}</span></span>;
          })}
        </div>
      </div>

      {/* The door. After you win, cut the lock. */}
      <div {...doorFinger} className={`absolute inset-x-0 top-0 z-[75] touch-none ${door >= 100 || phase === "door" ? "" : "pointer-events-none"}`} style={{ height: c.H }}>
       <div key={shake} className={`absolute inset-0 ${shake ? "animate-shake" : ""}`}>
       <MovingDoor type={box.key} w={c.W} h={c.H} open={wide} turn={lift / 90} live={lift > 0} shut={door >= 100 && phase !== "door"}>
        <span aria-hidden className="unit-plate" style={c.tall ? { left: "50%", top: "21%", transform: "translateX(-50%)" } : { right: 18 + c.right, top: 60 + c.top }}>{plate}</span>
        {phase === "door" && !lift && <Hand move={kind === "roll" ? "up" : "side"} style={{ left: "50%", top: kind === "wheel" ? "52%" : "62%" }} className="!text-[76px]" />}
        {phase === "loading" && <span className="dots dots-big absolute left-1/2 top-[60%] -translate-x-1/2"><i /><i /><i /></span>}
        {phase === "sold" && (
          <button type="button" onClick={(e) => { if (e.detail === 0 && canCut) onCut(); }} aria-label={canCut ? "Cut the lock" : "Locked"} className="absolute left-1/2 top-[60%] -translate-x-1/2 w-[190px] h-[150px]">
            <span className={`absolute left-[42px] top-0 text-[104px] leading-none drop-shadow-[0_8px_10px_rgba(0,0,0,0.6)] ${cut ? "animate-lock-drop" : ""}`}>{cut ? "🔓" : "🔒"}</span>
            {(canCut || cut) && <span className={`absolute right-[-26px] top-[-18px] text-[92px] leading-none drop-shadow-[0_8px_10px_rgba(0,0,0,0.6)] ${cut ? "rotate-[-30deg]" : "animate-snip"}`}>✂️</span>}
            {canCut && <Hand style={{ left: "52%", top: "66%" }} className="!text-[60px]" />}
          </button>
        )}
       </MovingDoor>
       </div>
      </div>
    </div>
  );
}

// Money pours into the bar as things come out. Past the white line, you're in profit.
function WorthBar({ c, paid, worth, who }: { c: Canvas; paid: number; worth: number; who: RivalPublic | null }) {
  const full = Math.min(1, worth / Math.max(1, paid * 1.7)), line = 100 / 1.7, good = worth >= paid, w = Math.min(c.tall ? 500 : 620, c.W - 28);
  return (
    <div className="absolute z-[88] flex items-center gap-3 pointer-events-none" style={{ left: (c.W - w) / 2, width: w, bottom: (c.tall ? 44 : 30) + c.bottom }}>
      {who && <Face k={who.look} mood={good ? "happy" : "neutral"} badged={false} size={76} className="-mb-6" />}
      <p key={worth} className={`big-num !text-[46px] text-center ${c.tall ? "absolute inset-x-0 -top-[58px]" : "w-[118px] shrink-0"} ${good ? "text-lime-300" : "text-amber-200"} ${worth ? "animate-price" : ""}`}><CountUp value={worth} ms={350} /></p>
      <div className="relative flex-1">
        <div className="relative h-9 rounded-full border-[3px] border-stone-950 bg-stone-900 overflow-hidden shadow-[0_6px_14px_rgba(0,0,0,0.6)]">
          <div className="absolute inset-0 origin-left transition-transform duration-300" style={{ transform: `scaleX(${full})`, background: good ? "linear-gradient(180deg,#b6f08a,#3f9a4a)" : "linear-gradient(180deg,#ffd98a,#c9772a)" }} />
        </div>
        <i aria-hidden className="absolute -top-1 -bottom-1 w-1 rounded bg-white shadow-[0_0_6px_#000]" style={{ left: `${line}%` }} />
        <span className="absolute top-[38px] -translate-x-1/2 font-display text-[17px] text-white drop-shadow-[0_1px_2px_#000] whitespace-nowrap" style={{ left: `${line}%` }}>paid {fmt(paid)}</span>
      </div>
    </div>
  );
}

// A treasure fills the whole screen for a moment.
function Jackpot({ c, item, mine }: { c: Canvas; item: CrateItem; mine: boolean }) {
  return (
    <div className="absolute inset-0 z-[110] flex flex-col items-center justify-center pointer-events-none bg-stone-950/75 animate-fade">
      <span aria-hidden className="absolute animate-rays" style={{ left: c.W / 2 - 420, top: c.H / 2 - 460, width: 840, height: 840, background: `repeating-conic-gradient(${mine ? "rgba(255,206,84,0.5)" : "rgba(200,190,180,0.25)"} 0 11deg, transparent 11deg 26deg)`, maskImage: "radial-gradient(circle,#000 10%,transparent 66%)", WebkitMaskImage: "radial-gradient(circle,#000 10%,transparent 66%)" }} />
      {mine && <span className="relative"><Burst n={26} spread={260} drop={460} size={36} /></span>}
      <motion.p initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 15 }} className="game-title relative text-[68px]">Jackpot!</motion.p>
      <motion.div initial={{ scale: 0, rotate: -160 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 160, damping: 12 }} className="relative"><ItemArt emoji={item.emoji} style={{ width: 230, height: 230, fontSize: 150 }} /></motion.div>
      <p className="big-num relative text-yellow-200">{fmt(item.trueValue)}</p>
    </div>
  );
}

// End of the morning: everyone stands on their profit.
// "YOUR TURN!" flashes the moment the paddle wakes up, with a pop and a buzz, then fades.
function TurnCue({ top }: { top: number }) {
  useEffect(() => { sfx.pop(); buzz("tap"); }, []);
  return (
    <div className="absolute inset-x-0 z-[96] flex justify-center pointer-events-none" style={{ top }}>
      <span role="status" className="sr-only">Your turn to bid</span>
      <motion.span aria-hidden className="turn-cue" initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: [0.3, 1.2, 1, 1.1, 1, 1.1, 1, 0.92], opacity: [0, 1, 1, 1, 1, 1, 1, 0] }} transition={{ duration: 2.4, times: [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.85, 1] }}>
        YOUR TURN!
      </motion.span>
    </div>
  );
}

function Podium({ rivals, tally, onDone }: { rivals: RivalPublic[]; tally: Record<string, number>; onDone: () => void }) {
  const people = [...rivals.map((r) => ({ key: r.key, name: r.name, look: r.look })), { key: "player", name: "You", look: "" }].map((p) => ({ ...p, profit: tally[p.key] ?? 0 }));
  const top = Math.max(1, ...people.map((p) => Math.abs(p.profit))), best = Math.max(...people.map((p) => p.profit));
  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Today's yard results">
        {(c) => {
          const w = Math.min(120, (c.W - 24) / 4), base = c.tall ? 176 : 30, room = c.H - base - (c.tall ? 320 : 300);
          return (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/scenes/auction-yard.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.35), transparent 30%, rgba(15,9,6,0.85) 92%)" }} />
              {/* Says what the bars mean, so a new player can read the podium. */}
              <div className="absolute inset-x-0 flex flex-col items-center gap-1 text-center z-10" style={{ top: (c.tall ? 22 : 10) + c.top }}>
                <h2 className="game-title text-[44px] leading-none">Auction results</h2>
                <span className="badge-word !text-[17px]">Profit each bidder made today</span>
              </div>
              <div className="absolute" style={{ left: (c.tall ? c.W / 2 : c.W / 2 - 70) - w * 2, bottom: base + c.bottom, width: w * 4 }}>
                {people.map((p, i) => {
                  const h = 46 + Math.max(0, p.profit / top) * room, crown = p.profit === best && best > 0;
                  return (
                    <div key={p.key} className="absolute bottom-0" style={{ left: i * w + 4, width: w - 8 }}>
                      <motion.div initial={{ height: 12 }} animate={{ height: h }} transition={{ type: "spring", stiffness: 60, damping: 11, delay: 0.3 + i * 0.15 }} className="relative rounded-t-lg border-x-2 border-t-2 border-stone-950/80" style={{ background: p.profit < 0 ? "linear-gradient(90deg,#7c2f25,#b3473a 45%,#6c1d19)" : p.key === "player" ? "linear-gradient(90deg,#2b6b40,#5fa862 45%,#1f5232)" : "linear-gradient(90deg,#7c4f2a,#c08a4e 45%,#6b4122)" }}>
                        <span className="absolute inset-x-0 top-2 text-center font-display text-[22px] text-white drop-shadow-[0_2px_2px_#000]">{p.profit ? `${p.profit > 0 ? "+" : "−"}${fmt(Math.abs(p.profit))}` : "0"}</span>
                        <div className="absolute inset-x-0 bottom-full flex flex-col items-center">
                          {crown && <motion.span initial={{ y: -300, rotate: 200 }} animate={{ y: 0, rotate: -8 }} transition={{ delay: 1.3, type: "spring", stiffness: 160, damping: 12 }} className="text-[46px] leading-none -mb-3 z-10">👑</motion.span>}
                          {p.key === "player" ? <You size={w - 18} className="mb-1.5" /> : <Face k={p.look} mood="neutral" badged={false} size={w} className={p.profit > 0 ? "animate-bob" : p.profit < 0 ? "grayscale" : ""} />}
                        </div>
                      </motion.div>
                    </div>
                  );
                })}
              </div>
              <Round icon="🏪" label="Open the shop" tone="green" size={108} className="!absolute animate-bob" style={c.tall ? { left: c.W / 2 - 54, bottom: 22 + c.bottom } : { right: 34 + c.right, bottom: 34 + c.bottom }} onClick={() => { sfx.register(); onDone(); }} />
              <span aria-hidden className="badge-word !text-[19px] !absolute" style={c.tall ? { left: 0, width: c.W, textAlign: "center", bottom: 140 + c.bottom } : { right: 34 + c.right, width: 108, textAlign: "center", bottom: 148 + c.bottom }}>Open your shop</span>
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}

// Profit (or loss) rolls into place like a fruit-machine counter.
function ProfitReel({ paid, worth }: { paid: number; worth: number }) {
  const profit = worth - paid;
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), 250);
    const ticks = Array.from({ length: 5 }, (_, i) => setTimeout(() => sfx.tick(), 300 + i * 160));
    return () => { clearTimeout(t); ticks.forEach(clearTimeout); };
  }, []);
  const color = profit >= 0 ? "#16a34a" : "#dc2626";
  const chars = [profit >= 0 ? "+" : "−", ...fmt(Math.abs(profit))];
  return (
    <div aria-label={`${profit >= 0 ? "Profit" : "Loss"} ${fmt(Math.abs(profit))}`} className="relative mx-auto flex gap-1.5 rounded-2xl border-2 border-stone-950/80 bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-500 p-2.5 w-fit shadow-[0_18px_40px_rgba(0,0,0,0.7)]">
      <i aria-hidden className="absolute left-8 bottom-full w-1 h-[400px] bg-stone-950" /><i aria-hidden className="absolute right-8 bottom-full w-1 h-[400px] bg-stone-950" />
      {chars.map((ch, i) => <ReelCell key={i} ch={ch} go={go} delay={i * 130} color={color} wide={chars.length < 6} />)}
    </div>
  );
}
function ReelCell({ ch, go, delay, color, wide }: { ch: string; go: boolean; delay: number; color: string; wide: boolean }) {
  const H = 92;
  return (
    <div className={`relative overflow-hidden rounded-lg border border-stone-950/80 ${ch === "," ? "w-5" : wide ? "w-[62px]" : "w-[50px]"}`} style={{ height: H, background: "linear-gradient(180deg,#c9bfae,#fffdf5 30%,#fffdf5 70%,#c9bfae)" }}>
      {/\d/.test(ch) ? (
        <div className="absolute inset-x-0 top-0 transition-transform ease-out" style={{ transform: `translateY(-${(go ? 20 + Number(ch) : 0) * H}px)`, transitionDuration: "1050ms", transitionDelay: `${delay}ms` }}>
          {Array.from({ length: 30 }, (_, i) => <div key={i} className="flex items-center justify-center font-display text-[62px]" style={{ height: H, color, WebkitTextStroke: "2px #1a0f08" }}>{i % 10}</div>)}
        </div>
      ) : <div className="h-full flex items-center justify-center font-display text-[46px]" style={{ color, WebkitTextStroke: "1.5px #1a0f08" }}>{ch}</div>}
    </div>
  );
}
