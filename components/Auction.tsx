"use client";
// THE MORNING AUCTION: three containers go under the hammer, one after another.
// Each one: 5 seconds to inspect what's in the open (sealed boxes stay a mystery),
// the rivals open with a bidding war, then you Bid or Leave while the auctioneer
// calls "Going once… going twice… SOLD!". Win it, and you choose what goes in your
// van to the shop. Everything else is sold right there at the yard.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ItemArt } from "./Art";
import Face, { type Mood } from "./Face";
import { loadAlbum } from "@/lib/album";
import { RARITY_LABEL, rarityFor } from "@/lib/rarity";
import { say, sfx, setMusicHeat } from "@/lib/sound";
import { PowerBar, type PowerKey, type Powers } from "./Powers";
import { SPEEDS, SPEED_ORDER, TIMING, scale, useBeats, type Beat, type OnStage, type Speed } from "@/lib/pacing";
import SpeechBubble from "./ui/SpeechBubble";
import { motion, MotionConfig } from "motion/react";
import PortraitCard, { type Act } from "./ui/PortraitCard";
import ContainerDoor from "./ui/ContainerDoor";
import { buzz } from "@/lib/haptics";
import { Overlay, Panel } from "./ui/Popup";
import { styleOf, useLook } from "./Cosmetics";
import type { ShareData } from "./ui/ShareCard";
import type { DailyMark, DailyOutcome } from "@/lib/progress";
import AuctionTimer from "./ui/AuctionTimer";
import HypeMeter from "./ui/HypeMeter";
import BidButton, { QuickBids } from "./ui/BidButton";
import { CountUp, MissedOut, RarityGlow } from "./ui/CrateReveal";
import StorageRoom, { MysteryChest } from "./ui/StorageRoom";
import { CONTAINERS, containersForDay, type ContainerKey, type ContainerType } from "@/lib/game/containers";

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
const VAN_SPACE = 3; // items you can take to the shop each day
const YARD_RATE = 0.7; // what the yard pays for everything else
const LOTS = 3;
const BIG_WIN = 1000; // profit on one container that earns a share card

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Auction error");
  return json as T;
}

type Phase = "loading" | "inspect" | "war" | "bidding" | "sold" | "open" | "reel" | "van" | "intro" | "standings" | "error";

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
const READS: Record<ReadKey, { text: string; color: string }> = {
  out: { text: "✋ Out of cash", color: "bg-stone-300" },
  nearly: { text: "😰 Nearly out", color: "bg-lime-300" },
  some: { text: "🤔 Some left", color: "bg-amber-300" },
  deep: { text: "💰 Deep pockets", color: "bg-rose-300" },
  bluffing: { text: "🎭 BLUFFING!", color: "bg-fuchsia-300" },
};
const TAUNTS: Record<string, string> = {
  rose: "Blink and it's mine, sweetie.",
  vinnie: "Deep pockets, baby. Bottomless.",
  hank: "I don't overpay. Not once. Not ever.",
  tiffany: "You won't even see me coming.",
  cordelia: "Oh look, the help came to bid. Adorable.",
};
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export default function Auction({ day, seed, sessionId, player, history, cash, demo, renderThinking, onLot, onDone, powers, spendPower, speed, onSpeed, onShare, daily = false, onDaily }: {
  day: number; seed: string; sessionId: string; player: string; history: unknown[]; cash: number; demo: boolean;
  renderThinking: (title: string, info: ThinkInfo) => ReactNode;
  onLot: (r: LotResult) => void;
  onDone: () => void;
  powers: Powers; spendPower: (k: PowerKey) => boolean;
  speed: Speed; onSpeed: (s: Speed) => void;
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
  const [shown, setShown] = useState(0);
  const [ai, setAi] = useState<ThinkInfo | null>(null);
  const [bump, setBump] = useState(0);
  const [door, setDoor] = useState(100); // % of the doorway the roll-up door covers
  const [inspected, setInspected] = useState<Record<number, boolean>>({});
  const [inspecting, setInspecting] = useState<number | null>(null);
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
  const [missed, setMissed] = useState(false); // the "you missed out" card is showing
  const heat = (n: number) => setHype((h) => Math.min(100, h + n));
  const tokenRef = useRef("");
  const deadline = useRef<number | null>(null);
  const lastTick = useRef(99);
  const callStage = useRef(0);
  const highRef = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lots = useRef<Record<number, Promise<StartResp>>>({});
  const started = useRef(false);
  const actions = useRef<{ runWar: () => void; settle: () => void }>({ runWar: () => {}, settle: () => {} });

  const box: ContainerType = CONTAINERS[data?.container ?? order[lotNo - 1]] ?? CONTAINERS.storage;
  const rivals = data?.rivals ?? [];
  const nameOf = (key: string) => (key === "player" ? "You" : rivals.find((r) => r.key === key)?.name ?? "A rival");
  const talking = beats.busy; // someone is still thinking or talking: the clock waits
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  // Fetch a container (the next one loads in the background while you bid on this one).
  function fetchLot(n: number) {
    if (!lots.current[n]) {
      lots.current[n] = post<StartResp>({ mode: "start", day, seed, history, player, sessionId, lot: n, daily });
      lots.current[n].catch(() => { delete lots.current[n]; });
    }
    return lots.current[n];
  }

  async function startLot(n: number) {
    timers.current.forEach(clearTimeout); timers.current = [];
    deadline.current = null; callStage.current = 0; lastTick.current = 99;
    beats.clear(); setHype(0); setReads(null); setReadUsed(false); setMissed(false);
    setLotNo(n); setPhase("loading"); setData(null); setResult(null); setShown(0); setFolded({});
    setInspected({}); setInspecting(null); setFlashMode(false); setFlashes({}); setLockCut(false); setJackpot(null); setKeep({});
    setDoor(100); setHigh(0); setHighBy(""); setBusy(false);
    try {
      const r = await fetchLot(n);
      if (n < lotCount) fetchLot(n + 1).catch(() => {});
      tokenRef.current = r.stateToken;
      setData(r);
      setStep(r.step);
      setAi({ reasoning: "", trace: r.ai.trace, source: r.ai.source, model: r.ai.model, ms: r.ai.ms, error: r.ai.error, hidden: !demo });
      if (n === 1) setPhase("intro"); // meet today's rivals first
      else beginInspect(n);
    } catch {
      setPhase("error");
    }
  }

  function beginInspect(n: number) {
    setPhase("inspect");
    later(() => { setDoor(0); sfx.whoosh(); }, 300); // the roll-up door goes up
    const secs = scale(TIMING.inspect, speed) / 1000;
    say(`Lot ${n}! Auction starts in ${Math.round(secs)} seconds!`);
    setClockTotal(secs); setTimeLeft(secs);
    deadline.current = Date.now() + secs * 1000 + 800;
  }

  // Start (or restart) the bidding clock. Only ever called once nobody is talking.
  function armClock() {
    const secs = scale(TIMING.round, speed) / 1000;
    callStage.current = 0; lastTick.current = 99;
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
    setPhase("war"); setInspecting(null); setFlashMode(false);
    sfx.gavel();
    setCall("Bidding starts NOW!");
    say("Bidding starts now!");
    const steps: Beat[] = [{ kind: "wait", ms: TIMING.beforeWar }];
    data.war.forEach((w, i) => steps.push(
      { kind: "think", who: w.key },
      { kind: "do", run: () => { setHigh(w.bid); setHighBy(w.key); setBump((b) => b + 1); setCall(i === 0 ? `We open at ${fmt(w.bid)}!` : `${fmt(w.bid)} from ${nameOf(w.key)}!`); sfx.rival(); heat(8); } },
      { kind: "say", who: w.key, text: w.line, amount: w.bid },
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
          { kind: "do", run: () => { setCall("SOLD to… WAIT!"); say("Sold to, wait!"); sfx.whoosh(); } },
          { kind: "wait", ms: 700 },
          { kind: "do", run: () => { setHigh(sn.bid); setHighBy(sn.key); setStep(r.step); setBump((b) => b + 1); setReads(null); heat(25); setCall(`${fmt(sn.bid)} from ${nameOf(sn.key)}, at the last second!`); sfx.rival(); } },
          { kind: "say", who: sn.key, text: sn.line, amount: sn.bid },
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
        setCall(`SOLD! To ${r.won ? "YOU" : nameOf(r.winner)} for ${fmt(r.price)}!`);
        say(r.won ? "Sold! To you!" : `Sold! To ${nameOf(r.winner)}!`);
        setAi((a) => (a ? { ...a, reasoning: r.reasoning, hidden: false } : a));
        if (!r.won) later(openDoor, 1700);
      };
      // The rivals sometimes fight it up after you've stopped. Show that fight instead of a silent price jump.
      if (!r.won && r.price > highRef.current) {
        beats.push(
          { kind: "do", run: () => { setCall("Wait! A late bid!"); say("Wait! A late bid!"); sfx.rival(); } },
          ...(r.runnerUp ? [
            { kind: "think", who: r.runnerUp.key },
            { kind: "do", run: () => { setHigh(r.runnerUp!.bid); setHighBy(r.runnerUp!.key); setBump((b) => b + 1); setCall(`${fmt(r.runnerUp!.bid)} from ${nameOf(r.runnerUp!.key)}!`); sfx.rival(); } },
            { kind: "say", who: r.runnerUp.key, text: "That's my limit!", amount: r.runnerUp.bid },
          ] as Beat[] : []),
          { kind: "think", who: r.winner },
          { kind: "do", run: () => { setHigh(r.price); setHighBy(r.winner); setBump((b) => b + 1); setCall(`${fmt(r.price)} from ${nameOf(r.winner)}!`); } },
          { kind: "say", who: r.winner, text: "Not so fast!", amount: r.price },
          { kind: "do", run: hammer },
        );
      } else hammer();
    } catch {
      setPhase("error");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { actions.current = { runWar, settle }; highRef.current = high; });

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
          if (stage === 1) { setCall(pick([`At ${h}, going once…`, `${h} once…`])); say("Going once!"); }
          if (stage === 2) { setCall(pick([`At ${h}, going twice…`, `${h} twice…`])); say("Going twice!"); }
        }
      }
      if (left <= 0) {
        deadline.current = null;
        if (phase === "inspect") actions.current.runWar(); else actions.current.settle();
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, speed]);

  function inspectItem(i: number) {
    if (phase !== "inspect" || inspecting !== null || inspected[i]) return;
    sfx.tap();
    setInspecting(i);
    later(() => { setInspected((s) => ({ ...s, [i]: true })); setInspecting(null); sfx.pop(); }, 900);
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

  function usePower(k: PowerKey) {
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
      setCall(Object.values(r.reads).includes("bluffing") ? "Somebody's bluffing…" : "You read their faces…");
    } catch { setCall("They gave nothing away."); }
    beats.push({ kind: "wait", ms: 2500 }, { kind: "do", run: () => { armClock(); setBusy(false); } });
  }

  async function bid(amount: number) {
    if (busy || beats.busy || phase !== "bidding" || highBy === "player" || amount > cash) return;
    deadline.current = null; // pause the clock while rivals think
    setBusy(true);
    sfx.bid(); buzz("bid");
    setHigh(amount); setHighBy("player"); setBump((b) => b + 1);
    setCall(amount - high >= step * 4 ? `WOW! ${fmt(amount)} from YOU!` : `${fmt(amount)} from YOU!`);
    heat(10 + Math.min(20, ((amount - high) / step) * 2)); setReads(null);
    beats.push({ kind: "say", who: "player", text: "Me!", amount, hold: TIMING.playerBubble });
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
          { kind: "do", run: () => { setHigh(rv.bid); setHighBy(rv.key); setBump((b) => b + 1); sfx.rival(); heat(12); setFolded((o) => ({ ...o, [rv.key]: false })); setCall(`${fmt(rv.bid)} from ${nameOf(rv.key)}!`); } },
          { kind: "say", who: rv.key, text: rv.line, amount: rv.bid },
        );
      }
      steps.push({ kind: "do", run: () => {
        setHigh(r.high); setHighBy(r.highBy); setStep(r.step);
        setCall(r.highBy === "player" ? pick([`I have ${fmt(r.high)}! Anyone else?`, `${fmt(r.high)} from YOU! ${ask(r.high + r.step)}`]) : ask(r.high + r.step));
        say(r.highBy === "player" ? `${r.high}! Anyone else?` : `${r.high}! Do I hear ${r.high + r.step}?`);
        armClock(); // the clock only restarts once everyone has finished talking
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

  // Opening. Your container: tap to pull each thing out. A rival's: it empties by itself.
  function revealOne() {
    if (!result || shown >= result.items.length) return;
    const it = result.items[shown];
    setShown((x) => Math.min(x + 1, result.items.length));
    buzz(it.jackpot ? "win" : "tap");
    if (it.jackpot) { sfx.win(); setJackpot(it); } else if (it.junk) sfx.buzzer(); else sfx.rarity(rarityFor(it.trueValue));
  }
  function revealAll() { if (result) { setShown(result.items.length); sfx.coin(); } }
  useEffect(() => {
    if (phase !== "open" || !result) return;
    if (shown >= result.items.length) {
      if (!result.won) { const t = setTimeout(() => setMissed(true), 1000); return () => clearTimeout(t); }
      const t = setTimeout(() => { (result.total >= result.price ? sfx.win : sfx.lose)(); setPhase("reel"); }, 1300);
      return () => clearTimeout(t);
    }
    if (result.won) return;
    const t = setTimeout(() => { const it = result.items[shown]; setShown((x) => x + 1); if (it.jackpot) setJackpot(it); (it.junk ? sfx.buzzer : sfx.pop)(); }, shown === 0 ? 1100 : scale(TIMING.revealItem, speed));
    return () => clearTimeout(t);
  }, [phase, result, shown, speed]);

  // Pick what goes in the van; everything else sells at the yard.
  const keptIdx = Object.keys(keep).filter((k) => keep[Number(k)]).map(Number);
  const yardCash = result ? result.items.reduce((s, it, i) => s + (keptIdx.includes(i) ? 0 : Math.round(it.trueValue * YARD_RATE)), 0) : 0;
  function toggleKeep(i: number) {
    if (!result) return;
    const it = result.items[i];
    if (it.junk || !it.itemToken) return;
    if (!keep[i] && keptIdx.length >= vanLeft) { sfx.buzzer(); return; }
    sfx.tap();
    setKeep((k) => ({ ...k, [i]: !k[i] }));
  }
  function next() {
    if (daily) { onDone(); return; }
    if (result?.won) {
      const kept = keptIdx.map((i) => result.items[i]);
      onLot({ won: true, price: result.price, kept, yardCash, profit: result.total - result.price });
      setVanLeft((v) => v - kept.length);
      if (yardCash > 0) sfx.coin();
    }
    if (lotNo < lotCount) startLot(lotNo + 1); else { setJackpot(null); setPhase("standings"); sfx.whoosh(); }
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
  const totalSeconds = clockTotal;

  if (phase === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 py-24">
        <LotDots order={order} lotNo={lotNo} />
        <div className="w-28 h-28 rounded-full border-2 border-amber-300 bg-stone-800 overflow-hidden flex items-end justify-center animate-bob"><Face k="auctioneer" mood="neutral" size={108} /></div>
        <p className="on-scene text-base text-center">The auctioneer is walking to {daily ? "today's crate" : `container ${lotNo} of ${LOTS}`}…</p>
      </div>
    );
  }
  if (phase === "error" || !data) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <div className="text-6xl">📦</div>
        <p>This container couldn&apos;t be auctioned.</p>
        <button className="btn-primary" onClick={() => (lotNo < lotCount ? startLot(lotNo + 1) : onDone())}>{lotNo < lotCount ? "➡️ Next container" : daily ? "🏠 Home" : "Open the shop"}</button>
      </div>
    );
  }

  const callText = phase === "inspect" ? `Bidding starts in ${Math.ceil(timeLeft)}s. Tap items to check them!`
    : phase === "open" ? (result?.won ? "Let's see what you got!" : `Let's see what ${nameOf(result?.winner ?? "")} got…`) : call;
  const collect = (phase === "open" || phase === "reel") && !!result?.won;
  const valueSoFar = result ? result.items.slice(0, shown).reduce((t, it) => t + it.trueValue, 0) : 0;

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

  // End of the day: who made the most money at the yard?
  if (phase === "standings") {
    const people = [...rivals.map((r) => ({ key: r.key, name: r.name, look: r.look })), { key: "player", name: "YOU", look: "" }]
      .map((p) => ({ ...p, profit: tally[p.key] ?? 0, bought: p.key in tally }))
      .sort((x, y) => y.profit - x.profit);
    const top = Math.max(1, ...people.map((p) => Math.abs(p.profit)));
    const place = (i: number) => 1 + people.filter((p) => p.profit > people[i].profit).length;
    const ord = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);
    return (
      <div className="flex flex-col gap-3 animate-pop">
        <Panel title="Today's yard results">
          <div className="flex flex-col gap-2.5">
            {people.map((p, i) => (
              <div key={p.key} className="flex items-center gap-2 animate-pop" style={{ animationDelay: `${i * 0.15}s` }}>
                <span className="w-9 font-display text-lg text-white text-right">{ord(place(i))}</span>
                <div className={`relative shrink-0 w-12 h-12 rounded-xl border-2 overflow-hidden flex items-end justify-center ${p.key === "player" ? "border-emerald-400 bg-emerald-900" : "border-sky-400 bg-slate-800"}`}>
                  {p.key === "player" ? <span className="font-display text-yellow-300 text-sm -rotate-6 self-center">YOU</span> : <Face k={p.look} mood={p.profit > 0 ? "happy" : p.profit < 0 ? "annoyed" : "neutral"} size={46} />}
                  {place(i) === 1 && p.profit > 0 && <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-base">👑</span>}
                </div>
                <div className="relative flex-1 h-10 rounded-xl bg-stone-950 border-2 border-stone-600 overflow-hidden">
                  {p.profit !== 0 && <div className={`absolute inset-y-0 left-0 ${p.profit > 0 ? "bg-gradient-to-b from-lime-400 to-emerald-600" : "bg-gradient-to-b from-rose-400 to-rose-700"}`} style={{ width: `${Math.max(18, (Math.abs(p.profit) / top) * 100)}%` }} />}
                  <span className="relative px-2 leading-10 font-black text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">
                    {!p.bought ? "Bought nothing" : p.profit === 0 ? "Broke even" : `${p.profit > 0 ? "+" : "−"}💰${fmt(Math.abs(p.profit))}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-sky-100/80 text-center mt-3">Profit = what the containers were worth − what was paid. Your van items still need selling in the shop!</p>
        </Panel>
        <button className="btn-go mx-auto" onClick={onDone}>Open the shop</button>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className={`flex flex-col gap-2.5 animate-pop ${phase !== "van" ? "side-by-side" : ""}`}>
      {phase !== "van" && (
        <Stage
          box={box} slots={data.slots} door={door} phase={phase} plate={daily ? "DAILY" : `${lotNo}/${LOTS}`}
          inspected={inspected} inspecting={inspecting} onInspect={inspectItem}
          flashes={flashes} flashMode={flashMode} onShine={shine}
          items={(phase === "open" || phase === "reel") && result ? result.items : null} shown={shown}
          lock={phase === "sold" ? (lockCut ? "cut" : "locked") : "none"} canCut={!!result?.won && !lockCut} onCut={openDoor}
          collect={collect} onCollect={revealOne} paid={result?.price ?? 0} value={valueSoFar}
          rivals={rivals} highBy={highBy} high={high} hype={bidding ? hype : 0} reads={bidding ? reads : null} onStage={bidding ? beats.stage : null} talking={talking} folded={bidding ? folded : {}} bump={bump} moodFor={moodFor}
          winner={result?.winner ?? null} timeLeft={timeLeft} totalSeconds={totalSeconds} frozen={frozen} busy={busy}
        />
      )}

      <div className="side-fit contents wide:flex flex-col gap-2.5">
      <div className="order-first flex items-center justify-between gap-2">
        {daily ? <span className="shrink-0 rounded-full border border-stone-950/80 bg-rose-500 text-white font-display text-base px-3 py-0.5">📅 #{data.daily}</span> : <LotDots order={order} lotNo={lotNo} />}
        <span className="on-scene font-display !font-normal text-[17px] leading-tight text-center">{box.name}</span>
        <SpeedChip speed={speed} onSpeed={onSpeed} />
      </div>

      {phase === "sold" && !result?.won && <p className="text-center text-base on-scene">{nameOf(result?.winner ?? "")} is cutting the lock…</p>}
      {phase === "open" && result?.won && shown < result.items.length && (
        <button className="btn-go mx-auto !py-2" onClick={revealAll}>⏩ Pull everything out</button>
      )}

      {jackpot && phase !== "van" && !missed && (
        <div className="relative rounded-3xl border border-stone-950/80 p-3 text-center animate-pop overflow-hidden" style={{ background: result?.won ? "radial-gradient(circle at 50% 30%, #fff7c2, #fbbf24 45%, #b45309)" : "radial-gradient(circle at 50% 30%, #e7e5e4, #a8a29e 50%, #57534e)" }}>
          <div className="absolute inset-0 pointer-events-none text-2xl">
            {result?.won && Array.from({ length: 10 }, (_, i) => <span key={i} className="absolute animate-float-up" style={{ left: `${8 + i * 9}%`, top: `${30 + (i % 3) * 20}%`, animationDelay: `${i * 0.12}s` }}>{i % 2 ? "✨" : "💰"}</span>)}
          </div>
          <p className="game-title text-4xl">{result?.won ? "Jackpot!" : "Missed a jackpot!"}</p>
          <ItemArt emoji={jackpot.emoji} className="w-24 h-24 mx-auto my-1 text-6xl animate-bob" />
          <p className="font-black text-stone-900">{jackpot.name}</p>
          <p className="game-num text-2xl text-emerald-900">💰 {fmt(jackpot.trueValue)}</p>
        </div>
      )}

      {/* SKIP/LEAVE · power-ups · BID, with the auctioneer's call as a subtitle above */}
      {bidding && (
        <>
          <div key={callText} aria-live="polite" className="rounded-xl bg-stone-950/80 px-3 py-2 text-center text-[17px] font-bold leading-tight text-amber-100 animate-pop">{callText}</div>
          <div className="flex items-center gap-3">
            <PowerBar compact powers={powers} where="auction" onUse={usePower} disabled={busy || talking || phase === "war"}
              used={{ flash: flashMode || Object.keys(flashes).length >= 2 || data.slots.every((s, i) => s.visible || flashes[i]), freeze: phase !== "bidding", read: phase !== "bidding" || readUsed }} />
            <QuickBids high={high} cash={cash} disabled={!canBid} onBid={bid} />
          </div>
          <div className="grid grid-cols-[2fr_3fr] gap-2 items-center">
            <button className="game-btn h-[68px] rounded-xl border border-stone-950/80 bg-gradient-to-b from-rose-400 via-rose-500 to-rose-700 text-white shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-1 active:shadow-none transition disabled:saturate-[0.5] disabled:brightness-[0.55] "
              disabled={phase === "inspect" ? false : phase !== "bidding" || busy || talking || highBy === "player"} onClick={() => { sfx.tap(); if (phase === "inspect") skip(); else settle(); }}>
              <span className="font-display text-2xl leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">{phase === "inspect" ? "SKIP" : "LEAVE"}</span>
              <span className="text-[12px] font-black opacity-90">{phase === "inspect" ? "start bidding" : "drop out"}</span>
            </button>
            <BidButton high={high} step={step} cash={cash} disabled={!canBid} onBid={bid}
              hint={phase === "inspect" || phase === "war" ? "get ready…" : highBy === "player" ? "you're winning!" : talking || busy ? "wait…" : cash < high + step ? "not enough cash" : null} />
          </div>
          {flashMode && <p className="text-center text-sm font-black text-yellow-200 animate-pulse -mt-1">🔦 Tap a sealed box to shine your light inside</p>}
          {Object.keys(flashes).length > 0 && (
            <div className="flex flex-col gap-1">
              {Object.entries(flashes).map(([i, f]) => (
                <div key={i} className="rounded-lg bg-yellow-100 text-stone-900 text-[11px] font-bold leading-snug px-2 py-1 border border-stone-950/80 animate-pop">
                  🔦 Box {Number(i) + 1}: {f.glimpse}. <i className="font-semibold">&ldquo;{f.clue}&rdquo;</i>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Meet today's rivals */}
      {phase === "intro" && (
        <Overlay>
          <Panel title={daily ? "Today's daily crate" : "Today's rivals"}>
            <div className="flex flex-col gap-2.5">
              {rivals.map((r, i) => (
                <div key={r.key} className="flex items-center gap-3 animate-pop" style={{ animationDelay: `${i * 0.15}s` }}>
                  <div className="shrink-0 w-16 h-16 rounded-2xl border-2 border-sky-400 bg-gradient-to-b from-stone-600 to-stone-900 overflow-hidden flex items-end justify-center"><Face k={r.look} mood="smug" size={62} /></div>
                  <div className="relative flex-1 rounded-xl bg-[#fbf3e2] px-2.5 py-1.5 text-stone-900">
                    <p className="font-display text-lg leading-tight">{r.name}</p>
                    <p className="text-[13px] font-bold leading-snug">{TAUNTS[r.key] ?? "Let's do this."}</p>
                    <span className="absolute -left-[5px] top-4 w-3 h-3 bg-[#fbf3e2] rotate-45" />
                  </div>
                </div>
              ))}
            </div>
            {daily && <p className="text-center text-[15px] font-black text-white mt-3">One crate, one try, {fmt(cash)} coins. Everyone gets the same crate and the same rivals today. Most profit wins!</p>}
            {data.hype && !daily && <p className="text-center text-sm font-bold text-amber-200 mt-3">🎙️ &ldquo;{data.hype}&rdquo;</p>}
          </Panel>
          <button className="btn-go mx-auto mt-3 text-2xl px-10" onClick={() => { sfx.tap(); beginInspect(1); }}>Start</button>
        </Overlay>
      )}

      {/* The profit reel */}
      {phase === "reel" && result && (
        <Overlay>
          <Panel title={result.total >= result.price ? "Container result" : "Container result"}>
            <ProfitReel paid={result.price} worth={result.total} />
            <p className="text-center text-sm font-bold text-sky-100 mt-2">Paid 💰{fmt(result.price)} · Worth 💰{fmt(result.total)}</p>
          </Panel>
          {brag && !daily && <button className="btn-primary mt-3" onClick={() => { sfx.tap(); onShare(brag); }}>Share this win</button>}
          <button className="btn-go mx-auto mt-3 text-2xl px-10" onClick={() => { sfx.tap(); if (daily) onDone(); else setPhase("van"); }}>Continue</button>
        </Overlay>
      )}

      {/* Choose what goes in the van */}
      {phase === "van" && result && (
        <VanPicker items={result.items} keep={keep} keptIdx={keptIdx} vanLeft={vanLeft} yardCash={yardCash} onToggle={toggleKeep}
          onDone={next} doneLabel={lotNo < lotCount ? `Next container (${lotNo + 1}/${LOTS})` : "See today's results"} />
      )}

      {/* A rival's container: see what you missed (or dodged) */}
      {phase === "open" && result && !result.won && missed && (
        <Overlay>
          <Panel title={result.total > result.price ? "You missed out!" : "Lucky escape!"}>
            <MissedOut winner={nameOf(result.winner)} price={result.price} total={result.total} items={result.items} />
          </Panel>
          <button className="btn-go mx-auto mt-3" onClick={next}>{lotNo < lotCount ? `Next container (${lotNo + 1}/${LOTS})` : daily ? "See my result" : "Today's results"}</button>
        </Overlay>
      )}

      {ai && !daily && renderThinking("Auctioneer AI set the rivals", ai)}
      </div>
    </div>
    </MotionConfig>
  );
}

// Profit (or loss) rolls into place like a fruit-machine counter.
function ProfitReel({ paid, worth }: { paid: number; worth: number }) {
  const profit = worth - paid;
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), 200);
    const ticks = Array.from({ length: 6 }, (_, i) => setTimeout(() => sfx.tick(), 300 + i * 220));
    return () => { clearTimeout(t); ticks.forEach(clearTimeout); };
  }, []);
  const color = profit >= 0 ? "#16a34a" : "#dc2626";
  const chars = [profit >= 0 ? "+" : "−", "💰", ...fmt(Math.abs(profit))];
  return (
    <div className="mx-auto flex gap-1 rounded-2xl border border-stone-950/80 bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-500 p-1.5 w-fit">
      {chars.map((ch, i) => <ReelCell key={i} ch={ch} go={go} delay={i * 200} color={color} />)}
    </div>
  );
}
function ReelCell({ ch, go, delay, color }: { ch: string; go: boolean; delay: number; color: string }) {
  const H = 56;
  const digit = /\d/.test(ch);
  const narrow = ch === ",";
  return (
    <div className={`relative overflow-hidden rounded-lg border border-stone-950/80 ${narrow ? "w-4" : "w-10"}`} style={{ height: H, background: "linear-gradient(180deg,#d6d3d1,#fffdf5 30%,#fffdf5 70%,#d6d3d1)" }}>
      {digit ? (
        <div className="absolute inset-x-0 top-0 transition-transform ease-out" style={{ transform: `translateY(-${(go ? 20 + Number(ch) : 0) * H}px)`, transitionDuration: "1500ms", transitionDelay: `${delay}ms` }}>
          {Array.from({ length: 30 }, (_, i) => <div key={i} className="flex items-center justify-center font-display text-4xl" style={{ height: H, color, WebkitTextStroke: "1.5px #1a0f08" }}>{i % 10}</div>)}
        </div>
      ) : (
        <div className="h-full flex items-center justify-center font-display text-3xl" style={{ color, WebkitTextStroke: ch === "💰" ? undefined : "1.5px #1a0f08" }}>{ch}</div>
      )}
    </div>
  );
}

// "Choose items to take": up to the van's free space goes to the shop, the yard buys the rest.
function VanPicker({ items, keep, keptIdx, vanLeft, yardCash, onToggle, onDone, doneLabel }: {
  items: CrateItem[]; keep: Record<number, boolean>; keptIdx: number[]; vanLeft: number; yardCash: number;
  onToggle: (i: number) => void; onDone: () => void; doneLabel: string;
}) {
  const used = VAN_SPACE - vanLeft;
  const [album] = useState(loadAlbum); // things you take go in your collection, so point out the new ones
  const sorted = items.map((it, i) => ({ it, i })).sort((a, b) => Number(a.it.junk) - Number(b.it.junk) || b.it.trueValue - a.it.trueValue);
  const vanValue = keptIdx.reduce((t, i) => t + items[i].trueValue, 0);
  return (
    <div className="flex flex-col gap-3 animate-pop">
      <Panel title="Choose items to take">
        {/* The van */}
        <div className="rounded-2xl border border-stone-950/80 bg-gradient-to-b from-[#2b6b40] to-[#17402a] p-2">
          <div className="flex items-center gap-2 font-display text-white text-lg drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">
            <span className="text-3xl">🚐</span> Take to shop
            <span className="ml-auto text-sm">worth 💰{fmt(vanValue)}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-1.5">
            {Array.from({ length: VAN_SPACE }, (_, s) => {
              if (s < used) return <div key={s} className="h-[66px] rounded-xl border border-stone-950/80 bg-stone-700 flex flex-col items-center justify-center text-stone-300"><span className="text-2xl">🔒</span><span className="text-[11px] font-black">full today</span></div>;
              const idx = keptIdx[s - used];
              if (idx === undefined) return <div key={s} className="h-[66px] rounded-xl border-2 border-dashed border-white/70 bg-black/20 flex items-center justify-center text-3xl"><span className="opacity-25 grayscale">📦</span></div>;
              const it = items[idx];
              return (
                <button key={s} onClick={() => onToggle(idx)} className="h-[66px] rounded-xl border border-stone-950/80 bg-amber-100 flex flex-col items-center justify-center animate-pop">
                  <ItemArt emoji={it.emoji} className="w-9 h-9 text-2xl" />
                  <span className="text-[11px] font-black text-emerald-800">💰{fmt(it.trueValue)}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] font-bold text-white/90 text-center mt-1">{vanLeft > 0 ? `Space for ${vanLeft - keptIdx.length} more today` : "Your van is full for today"}</p>
        </div>

        {/* Everything that came out */}
        <div className="grid grid-cols-3 gap-2 mt-3 max-h-[290px] overflow-y-auto p-1">
          {sorted.map(({ it, i }) => {
            const r = rarityFor(it.trueValue);
            const on = !!keep[i];
            return (
              <button key={i} onClick={() => onToggle(i)} disabled={it.junk}
                className={`relative rounded-2xl p-1.5 pt-2.5 text-center transition active:scale-90 border-2 ${it.junk ? "bg-stone-700 text-stone-300 border-stone-800 opacity-70" : on ? "bg-teal-900/60 border-lime-300 opacity-60" : "bg-gradient-to-b from-stone-700 to-stone-900 border-amber-300/40 text-white"}`}>
                {!it.junk && <span className={`absolute -top-2 left-1/2 -translate-x-1/2 font-display text-[11px] px-1 rounded border border-stone-950/80 ${RARITY_LABEL[r].color}`}>{RARITY_LABEL[r].text}</span>}
                {on ? <span className="absolute top-0.5 right-1 text-lg">✅</span>
                  : !it.junk && !album.includes(it.emoji) && <span className="absolute top-2.5 left-1 rounded bg-emerald-500 text-white font-display text-xs px-1.5">New</span>}
                <ItemArt emoji={it.emoji} className="w-11 h-11 mx-auto text-3xl" />
                <div className="text-[11px] font-bold leading-tight mt-0.5 line-clamp-1">{it.name}</div>
                <div className="font-display text-base drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">{it.junk ? "Junk" : `💰${fmt(it.trueValue)}`}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-900 border-2 border-slate-600 px-3 py-2">
          <span className="font-display text-white text-lg">🏷️ Sell now:</span>
          <span className="font-display text-2xl text-lime-300">💰{fmt(yardCash)}</span>
        </div>
        <p className="text-[13px] text-stone-200 text-center mt-1 leading-snug">The yard pays {Math.round(YARD_RATE * 100)}% of value for anything you leave behind. New items you take join your collection.</p>
      </Panel>
      <button className="btn-go mx-auto" onClick={onDone}>{doneLabel}</button>
    </div>
  );
}

// "1 · 2 · 3" progress through today's three containers.
function LotDots({ order, lotNo }: { order: ContainerKey[]; lotNo: number }) {
  return (
    <div className="flex gap-1.5">
      {order.map((k, i) => (
        <div key={k} className={`w-9 h-9 rounded-lg border border-stone-950/80 relative transition ${i + 1 === lotNo ? "scale-110 ring-2 ring-yellow-300" : i + 1 < lotNo ? "brightness-75 grayscale" : ""}`}>
          <div className="absolute inset-0 rounded-[5px] overflow-hidden"><ContainerDoor type={k} /></div>
          <span className="absolute -bottom-1.5 -right-1.5 bg-stone-900 text-amber-300 text-[11px] font-black rounded px-1">{i + 1}</span>
        </div>
      ))}
    </div>
  );
}

// THE STAGE: you stand inside the container. Bidders down the left (with YOU at the bottom),
// the auctioneer calling prices top right, items on the floor: things in the open at the front
// (tap to inspect during the 5-second look) and sealed mystery boxes stacked at the back.
function Stage({ box, slots, door, phase, plate, inspected, inspecting, onInspect, flashes, flashMode, onShine, items, shown, lock, canCut, onCut,
  collect, onCollect, paid, value, rivals, highBy, high, hype, reads, onStage, talking, folded, moodFor, winner, timeLeft, totalSeconds, frozen, busy }: {
  box: ContainerType; slots: Slot[]; door: number; phase: string; plate: string;
  inspected: Record<number, boolean>; inspecting: number | null; onInspect: (i: number) => void;
  flashes: Record<number, { glimpse: string; clue: string }>; flashMode: boolean; onShine: (i: number) => void;
  items: CrateItem[] | null; shown: number; lock: "none" | "locked" | "cut"; canCut: boolean; onCut: () => void;
  collect: boolean; onCollect: () => void; paid: number; value: number;
  rivals: RivalPublic[]; highBy: string; high: number; hype: number; reads: Record<string, ReadKey> | null; onStage: OnStage | null; talking: boolean; folded: Record<string, boolean>; bump: number;
  moodFor: (k: string) => Mood; winner: string | null; timeLeft: number; totalSeconds: number; frozen: boolean; busy: boolean;
}) {
  const open = phase === "open" || phase === "reel";
  const latest = items && shown > 0 ? items[shown - 1] : null;
  const live = phase === "inspect" || phase === "bidding";
  const back = slots.map((s, i) => ({ s, i })).filter((x) => !x.s.visible);
  const front = slots.map((s, i) => ({ s, i })).filter((x) => x.s.visible);
  const leader = (k: string) => (phase === "sold" || open ? winner === k : highBy === k);

  const look = useLook();
  const actFor = (k: string): Act => (folded[k] ? "fold" : onStage?.who === k ? (onStage.thinking ? "think" : onStage.amount ? "bid" : "idle") : "idle");

  const renderSlot = (s: Slot, i: number, big: boolean) => {
    const item = items?.[i];
    const revealed = !!item && i < shown;
    const shineable = flashMode && !s.visible && !flashes[i] && !open;
    const lit = !!flashes[i];
    const size = big ? "w-[84px] h-[84px] text-5xl" : "w-14 h-14 text-4xl";
    return (
      <button key={i} type="button" onClick={() => (s.visible ? onInspect(i) : onShine(i))}
        disabled={!(shineable || (s.visible && phase === "inspect" && !inspected[i]))}
        className={`group relative flex flex-col items-center justify-end rounded-xl transition-transform duration-150 enabled:hover:-translate-y-1.5 enabled:active:-translate-y-2.5 enabled:active:scale-110 ${shineable ? "animate-pulse [filter:drop-shadow(0_0_8px_#fde047)]" : ""}`}>
        {/* a glowing spotlight on the floor says "tap me" */}
        {s.visible && phase === "inspect" && !inspected[i] && inspecting !== i && (
          <span aria-hidden className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[115%] h-5 rounded-[50%] bg-yellow-200/70 blur-[3px] animate-pulse -z-10" />
        )}
        {revealed ? (
          <span className={`relative ${i === shown - 1 ? "isolate" : ""}`}>
            {i === shown - 1 && !item!.junk && <RarityGlow key={shown} rarity={rarityFor(item!.trueValue)} />}
            <ItemArt emoji={item!.emoji} className={`${size} animate-pop`} />
          </span>
        ) : s.visible ? (
          <ItemArt emoji={s.emoji!} className={`${size} ${inspecting === i ? "animate-bob" : ""}`} />
        ) : (
          <MysteryChest lit={lit} label={lit ? "" : "?"} size={back.length > 3 ? 58 : 70} />
        )}
        {/* a soft shadow on the floor, so things sit in the room instead of floating */}
        <span aria-hidden className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[80%] h-2.5 rounded-[50%] bg-black/40 blur-[2px] -z-10" />
        {!open && s.visible && (
          <span className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-1 text-[11px] font-black border border-stone-950/80 ${inspected[i] ? "bg-emerald-300 text-stone-900" : inspecting === i ? "bg-[#fbf3e2] text-stone-900" : "bg-stone-900/80 text-white"}`}>
            {inspected[i] ? `💰${fmt(s.low!)}–${fmt(s.high!)}` : inspecting === i ? "🔍…" : phase === "inspect" ? "🔍 tap" : "?"}
          </span>
        )}
        {revealed && i === shown - 1 && (
          <span key={`lbl${shown}`} className="absolute left-1/2 bottom-full z-50 pointer-events-none w-[130px] text-center font-display leading-tight animate-float-label"
            style={{ color: item!.junk ? "#d8ccbb" : "#ffe3a0", textShadow: "0 1px 2px #000, 0 0 10px rgba(0,0,0,0.9)" }}>
            <span className="block text-[13px]">{item!.name}</span>
            {!item!.junk && <span className={`inline-block rounded border border-stone-950/80 px-1.5 text-[11px] ${RARITY_LABEL[rarityFor(item!.trueValue)].color}`} style={{ textShadow: "none" }}>{RARITY_LABEL[rarityFor(item!.trueValue)].text}</span>}
            <span className="block text-2xl">{item!.junk ? "Junk" : `💰${fmt(item!.trueValue)}`}</span>
          </span>
        )}
        {!open && lit && <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] font-black rounded px-1 bg-yellow-200 text-stone-900 border border-stone-950/80">Box {i + 1}</span>}
      </button>
    );
  };

  return (
    <div className={`scene-fit relative h-[416px] rounded-3xl border border-stone-950/80 overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] bg-stone-900 ${phase === "sold" ? "animate-shake" : ""}`}>
      {/* The room itself, seen through the doorway */}
      <div className="absolute inset-x-0 top-10 bottom-0"><StorageRoom type={box.key} /></div>
      <div className="absolute inset-x-0 bottom-0 h-16 pointer-events-none" style={{ background: "linear-gradient(0deg, rgba(15,9,6,0.35), transparent)" }} />

      {/* Container frame along the top, with the lot plate */}
      <div className="absolute inset-x-0 top-0 h-10 z-40 border-b-[4px] border-stone-900" style={{ background: `linear-gradient(180deg,${box.frame[0]},${box.frame[1]})` }}>
        <div className="absolute left-1/2 -translate-x-1/2 top-1 px-4 py-0.5 rounded-lg bg-stone-900 border-2 border-stone-600 font-display text-xl text-amber-300 leading-tight">{plate}</div>
        <span className="absolute left-2 top-2.5 text-[11px] font-black text-white/90 drop-shadow">{box.plate}</span>
      </div>
      {/* The roll-up door */}
      <div className="absolute inset-x-0 top-10 z-30 transition-[height] duration-[1000ms] ease-in-out pointer-events-none"
        style={{ height: `calc(${door}% - ${door * 0.4}px)`, boxShadow: "0 6px 10px rgba(0,0,0,0.45)" }}>
        <div className="absolute inset-0 overflow-hidden"><div className="absolute inset-x-0 bottom-0 h-[376px]"><ContainerDoor type={box.key} /></div></div>
        {lock !== "none" && door >= 100 && (
          <button type="button" onClick={onCut} disabled={!canCut} className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center">
            <div className="relative w-28 h-16">
              <div className="absolute left-2 right-2 top-2 h-3 rounded-full bg-stone-700 border border-stone-950/80" />
              <span className={`absolute left-1/2 -translate-x-1/2 top-3 text-5xl drop-shadow ${lock === "cut" ? "animate-lock-drop" : ""}`}>{lock === "cut" ? "🔓" : "🔒"}</span>
              <span className={`absolute -right-3 -top-3 text-5xl ${lock === "locked" && canCut ? "animate-snip" : lock === "cut" ? "rotate-[-30deg]" : ""}`}>✂️</span>
            </div>
            {canCut && <span className="mt-1 whitespace-nowrap rounded-lg bg-stone-900 border-2 border-amber-300 px-2 py-0.5 text-sm font-black text-amber-200 animate-bob">✂️ Tap the lock!</span>}
          </button>
        )}
      </div>

      {/* Bidders down the left */}
      {!collect && <div className="absolute left-2 top-[100px] bottom-2.5 z-[41] flex flex-col justify-between w-[76px]">
        {rivals.map((r, n) => (
          <div key={r.key} className="relative">
            <PortraitCard who={r.look} name={r.name} mood={moodFor(r.key)} act={actFor(r.key)} leading={leader(r.key)} folded={!!folded[r.key]} caption={leader(r.key) && high ? `💰${fmt(high)}` : undefined} />
            {winner === r.key && <span className="absolute -top-2 -left-1 text-xl">👑</span>}
            {onStage?.who === r.key && !onStage.thinking && (
              <span key={`e${onStage.id}`} aria-hidden className="absolute left-1 -top-3 z-50 text-3xl animate-emote pointer-events-none">{onStage.amount ? EMOTES[r.key]?.bid : EMOTES[r.key]?.fold}</span>
            )}
            {reads?.[r.key] && (
              <span className={`absolute left-full ml-2 ${n === 0 ? "top-[54px]" : "top-5"} z-50 whitespace-nowrap rounded-lg border border-stone-950/80 px-2 py-0.5 text-[14px] font-black text-stone-900 animate-pop ${READS[reads[r.key]].color}`}>{READS[reads[r.key]].text}</span>
            )}
            {onStage?.who === r.key && (
              <motion.div key={onStage.id} initial={{ scale: 0.3, x: -14, opacity: 0 }} animate={{ scale: 1, x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 20 }}
                className={`absolute left-full ml-2.5 z-50 origin-left ${n === 0 ? "top-[60px]" : "top-2"}`}>
                <SpeechBubble thinking={onStage.thinking} name={r.name} amount={onStage.amount} text={onStage.text} />
              </motion.div>
            )}
          </div>
        ))}
        <div className="relative">
        {onStage?.who === "player" && <div key={onStage.id} className="absolute left-full ml-2.5 top-3 z-50 animate-pop"><SpeechBubble tone="you" amount={onStage.amount} text={onStage.text} /></div>}
        <PortraitCard who="player" back={styleOf(look, "card").value} badge={styleOf(look, "badge").value} name="You" mood="neutral" act={actFor("player")} leading={leader("player")} folded={false} caption={leader("player") && high > 0 ? `💰${fmt(high)}` : undefined} />
        </div>
      </div>}

      {/* The price, huge and centred, inside the shrinking clock ring; the auctioneer's call underneath */}
      {!collect && (
        <>
          <div className="absolute left-1/2 -translate-x-1/2 top-[46px] z-40">
            <AuctionTimer price={high} left={live ? timeLeft : 0} total={totalSeconds} size={112}
              paused={!live || busy || talking || frozen}
              label={phase === "inspect" ? `look ${Math.ceil(timeLeft)}s` : phase === "sold" || phase === "open" || phase === "reel" ? "SOLD" : frozen ? "🧊 frozen" : undefined} />
          </div>
          {live || phase === "war" ? <div className="absolute right-3 top-[112px] z-40"><HypeMeter level={hype} beating={live && !frozen} /></div> : null}
          <div className="absolute right-2 top-[58px] z-40 w-12 h-12 rounded-full border border-stone-950/80 bg-amber-200 overflow-hidden flex items-end justify-center"><Face k="auctioneer" mood={phase === "sold" ? "smug" : "happy"} size={48} /></div>
        </>
      )}

      {/* Your container: the scoreboard, falling cash and "tap to collect" */}
      {collect && (
        <div className="absolute inset-x-2 top-[48px] z-[46] pointer-events-none grid grid-cols-3 rounded-lg border border-amber-300/50 bg-stone-950/85 py-1 text-center font-display text-lg leading-tight text-white divide-x divide-amber-300/25">
          <div><span className="block font-sans text-xs font-semibold text-stone-300">Paid</span>{fmt(paid)}</div>
          <div><span className="block font-sans text-xs font-semibold text-stone-300">Worth</span><CountUp value={value} /></div>
          <div className={value >= paid ? "text-lime-300" : "text-rose-300"}><span className="block font-sans text-xs font-semibold text-stone-300">Profit</span><CountUp value={value - paid} sign /></div>
        </div>
      )}
      {collect && phase === "open" && items && shown > 0 && shown < items.length && (
        <p className="absolute bottom-1 inset-x-0 z-[46] pointer-events-none text-center on-scene font-display text-lg animate-pulse">Tap again!</p>
      )}
      {collect && latest && !latest.junk && (
        <div key={`cash${shown}`} className="absolute inset-0 z-[44] pointer-events-none overflow-hidden">
          {Array.from({ length: 14 }, (_, k) => (
            <span key={k} className="absolute text-2xl animate-cash-fall"
              style={{ left: `${(k * 37 + shown * 13) % 94}%`, top: `${5 + ((k * 17) % 35)}%`, animationDelay: `${(k % 7) * 0.06}s`, ["--rot" as string]: `${(k % 2 ? 1 : -1) * (140 + k * 15)}deg` } as CSSProperties}>💵</span>
          ))}
        </div>
      )}
      {collect && phase === "open" && items && shown < items.length && (
        <button type="button" onClick={onCollect} className="absolute inset-0 z-[45] flex items-start justify-center pt-[150px]">
          {shown === 0 ? <span className="font-display text-4xl text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)] animate-pulse">Tap to collect!</span> : <span className="sr-only">Tap!</span>}
        </button>
      )}

      {/* Items on the floor: sealed boxes at the back, things in the open at the front */}
      {/* Sealed crates stacked against the back wall; things in the open stand on the floor in front */}
      <div className={`absolute left-[88px] right-2 top-[204px] bottom-2 ${open ? "z-[42]" : "z-20"} flex flex-col justify-between`}>
        <div className="flex justify-center items-end -space-x-1 pr-7">
          {back.map(({ s, i }, k) => <div key={i} style={{ marginBottom: k % 2 ? 6 : 0 }}>{renderSlot(s, i, false)}</div>)}
        </div>
        <div className="flex justify-around items-end gap-x-1 px-1 pb-1">{front.map(({ s, i }) => renderSlot(s, i, true))}</div>
      </div>

      {phase === "sold" && (
        <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
          <div className="stamp text-amber-300 border-amber-300 bg-black/60 text-5xl">SOLD!</div>
        </div>
      )}
    </div>
  );
}

// Tap to cycle the game speed: Chill → Normal → Fast.
function SpeedChip({ speed, onSpeed }: { speed: Speed; onSpeed: (s: Speed) => void }) {
  const next = SPEED_ORDER[(SPEED_ORDER.indexOf(speed) + 1) % SPEED_ORDER.length];
  return (
    <button type="button" onClick={() => { sfx.tap(); onSpeed(next); }} aria-label={`Game speed: ${SPEEDS[speed].label}. Tap for ${SPEEDS[next].label}.`}
      className="shrink-0 rounded-full border border-stone-950/80 bg-amber-200 text-stone-900 text-xs font-black px-2 py-1 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-0.5">
      {SPEEDS[speed].icon} {SPEEDS[speed].label}
    </button>
  );
}
