"use client";
// THE MORNING AUCTION: three containers go under the hammer, one after another.
// Each one: 5 seconds to inspect what's in the open (sealed boxes stay a mystery),
// the rivals open with a bidding war, then you Bid or Leave while the auctioneer
// calls "Going once… going twice… SOLD!". Win it, and you choose what goes in your
// van to the shop. Everything else is sold right there at the yard.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ItemArt } from "./Art";
import Face, { type Mood } from "./Face";
import { RARITY_LABEL, rarityFor } from "@/lib/rarity";
import { say, sfx } from "@/lib/sound";
import { PowerBar, type PowerKey, type Powers } from "./Powers";
import { CONTAINERS, containersForDay, type ContainerKey, type ContainerType } from "@/lib/game/containers";

interface RivalPublic { key: string; name: string; look: string }
interface Slot { visible: boolean; name?: string; emoji?: string; low?: number; high?: number }
export interface CrateItem { name: string; emoji: string; category: string; trueValue: number; junk: boolean; paid: number; itemToken?: string; jackpot?: boolean }
export interface LotResult { won: boolean; price: number; kept: CrateItem[]; yardCash: number }
interface ThinkInfo { reasoning: string; trace: { tool: string; note: string }[]; source: "gemini" | "fallback"; model?: string; ms?: number; error?: string | null; hidden?: boolean }
interface StartResp {
  label: string; count: number; container: ContainerKey; lot: number; slots: Slot[]; rivals: RivalPublic[]; hype: string;
  war: { key: string; bid: number; line: string }[]; high: number; highBy: string; step: number; stateToken: string;
  ai: { source: "gemini" | "fallback"; model: string; ms: number; error: string | null; trace: { tool: string; note: string }[] };
}
interface SettleResp { won: boolean; winner: string; price: number; total: number; items: CrateItem[]; reasoning: string }

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const INSPECT_SECONDS = 5;
const ROUND_SECONDS = 6;
const VAN_SPACE = 3; // items you can take to the shop each day
const YARD_RATE = 0.7; // what the yard pays for everything else
const LOTS = 3;

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Auction error");
  return json as T;
}

type Phase = "loading" | "inspect" | "war" | "bidding" | "sold" | "open" | "error";

export default function Auction({ day, seed, sessionId, player, history, cash, demo, renderThinking, onLot, onDone, powers, spendPower }: {
  day: number; seed: string; sessionId: string; player: string; history: unknown[]; cash: number; demo: boolean;
  renderThinking: (title: string, info: ThinkInfo) => ReactNode;
  onLot: (r: LotResult) => void;
  onDone: () => void;
  powers: Powers; spendPower: (k: PowerKey) => boolean;
}) {
  const order = containersForDay(seed, day);
  const [lotNo, setLotNo] = useState(1);
  const [phase, setPhase] = useState<Phase>("loading");
  const [data, setData] = useState<StartResp | null>(null);
  const [high, setHigh] = useState(0);
  const [highBy, setHighBy] = useState("");
  const [step, setStep] = useState(50);
  const [call, setCall] = useState("");
  const [shouts, setShouts] = useState<Record<string, string>>({});
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(INSPECT_SECONDS);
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
  const tokenRef = useRef("");
  const deadline = useRef<number | null>(null);
  const lastTick = useRef(99);
  const callStage = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lots = useRef<Record<number, Promise<StartResp>>>({});
  const started = useRef(false);
  const actions = useRef<{ runWar: () => void; settle: () => void }>({ runWar: () => {}, settle: () => {} });

  const box: ContainerType = CONTAINERS[data?.container ?? order[lotNo - 1]] ?? CONTAINERS.storage;
  const rivals = data?.rivals ?? [];
  const nameOf = (key: string) => (key === "player" ? "You" : rivals.find((r) => r.key === key)?.name ?? "A rival");
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  // Fetch a container (the next one loads in the background while you bid on this one).
  function fetchLot(n: number) {
    if (!lots.current[n]) {
      lots.current[n] = post<StartResp>({ mode: "start", day, seed, history, player, sessionId, lot: n });
      lots.current[n].catch(() => { delete lots.current[n]; });
    }
    return lots.current[n];
  }

  async function startLot(n: number) {
    timers.current.forEach(clearTimeout); timers.current = [];
    deadline.current = null; callStage.current = 0; lastTick.current = 99;
    setLotNo(n); setPhase("loading"); setData(null); setResult(null); setShown(0); setShouts({}); setFolded({});
    setInspected({}); setInspecting(null); setFlashMode(false); setFlashes({}); setLockCut(false); setJackpot(null); setKeep({});
    setDoor(100); setHigh(0); setHighBy(""); setBusy(false);
    try {
      const r = await fetchLot(n);
      if (n < LOTS) fetchLot(n + 1).catch(() => {});
      tokenRef.current = r.stateToken;
      setData(r);
      setStep(r.step);
      setAi({ reasoning: "", trace: r.ai.trace, source: r.ai.source, model: r.ai.model, ms: r.ai.ms, error: r.ai.error, hidden: !demo });
      setCall(`Lot ${n} of ${LOTS}: ${CONTAINERS[r.container].name}! You've got ${INSPECT_SECONDS} seconds. Tap things to check them!`);
      setPhase("inspect");
      later(() => { setDoor(0); sfx.whoosh(); }, 300); // the roll-up door goes up
      say(`Lot ${n}! ${INSPECT_SECONDS} seconds to inspect!`);
      deadline.current = Date.now() + INSPECT_SECONDS * 1000 + 800;
    } catch {
      setPhase("error");
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startLot(1);
    const t = timers.current;
    return () => { t.forEach(clearTimeout); if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inspection over: the rivals open with a quick bidding war, then it's your turn.
  function runWar() {
    if (!data) return;
    setPhase("war"); setInspecting(null); setFlashMode(false);
    sfx.gavel();
    setCall("Bidding starts NOW!");
    say("Bidding starts now!");
    data.war.forEach((w, i) => later(() => {
      setHigh(w.bid); setHighBy(w.key); setShouts({ [w.key]: w.line }); setBump((b) => b + 1);
      setCall(`${fmt(w.bid)} from ${nameOf(w.key)}!`);
      sfx.rival();
    }, 700 + i * 850));
    later(() => {
      setHigh(data.high); setHighBy(data.highBy); setStep(data.step);
      setCall(`I have ${fmt(data.high)}! Do I hear ${fmt(data.high + data.step)}?`);
      say(`Do I hear ${data.high + data.step}?`);
      callStage.current = 0;
      setPhase("bidding");
      deadline.current = Date.now() + ROUND_SECONDS * 1000;
    }, 700 + data.war.length * 850);
  }

  async function settle() {
    deadline.current = null;
    setBusy(true);
    try {
      const r = await post<SettleResp>({ mode: "settle", stateToken: tokenRef.current, player, sessionId });
      setResult(r);
      setHigh(r.price); setHighBy(r.winner);
      setPhase("sold");
      setFlashMode(false);
      setDoor(100); // the door slams down
      sfx.gavel();
      setCall(`SOLD! To ${r.won ? "YOU" : nameOf(r.winner)} for ${fmt(r.price)}!`);
      say(r.won ? "Sold! To you!" : `Sold! To ${nameOf(r.winner)}!`);
      setAi((a) => (a ? { ...a, reasoning: r.reasoning, hidden: false } : a));
      if (!r.won) later(openDoor, 1700);
    } catch {
      setPhase("error");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { actions.current = { runWar, settle }; });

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
        const stage = left > 4 ? 0 : left > 2 ? 1 : left > 0 ? 2 : 3;
        if (stage !== callStage.current && stage < 3) {
          callStage.current = stage;
          if (stage === 1) { setCall("Going once…"); say("Going once!"); }
          if (stage === 2) { setCall("Going twice…"); say("Going twice!"); }
        }
      }
      if (left <= 0) {
        deadline.current = null;
        if (phase === "inspect") actions.current.runWar(); else actions.current.settle();
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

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
    if (k === "flash") {
      if (flashMode || Object.keys(flashes).length >= 2 || !spendPower("flash")) return;
      setFlashMode(true); sfx.tap();
    }
  }

  async function bid(amount: number) {
    if (busy || phase !== "bidding") return;
    deadline.current = null; // pause the clock while rivals think
    setBusy(true);
    sfx.bid();
    setHigh(amount); setHighBy("player"); setBump((b) => b + 1);
    setCall(`${fmt(amount)} from YOU!`);
    try {
      const r = await post<{ high: number; highBy: string; step: number; rival: { key: string; bid: number; line: string } | null; folded: { key: string; line: string }[]; stateToken: string }>({ mode: "bid", stateToken: tokenRef.current, amount });
      tokenRef.current = r.stateToken;
      const fresh: Record<string, string> = {};
      r.folded.forEach((f) => { fresh[f.key] = f.line; });
      setFolded((old) => { const n = { ...old }; r.folded.forEach((f) => { n[f.key] = true; }); return n; });
      setShouts(fresh);
      if (r.rival) {
        await new Promise((res) => setTimeout(res, 650)); // a dramatic pause before the rival shouts
        setShouts({ ...fresh, [r.rival.key]: r.rival.line });
        sfx.rival();
        setBump((b) => b + 1);
      }
      setHigh(r.high); setHighBy(r.highBy); setStep(r.step);
      setCall(r.highBy === "player" ? `I have ${fmt(r.high)} from YOU! Anyone else?` : `${fmt(r.high)} from ${nameOf(r.highBy)}! Do I hear ${fmt(r.high + r.step)}?`);
      say(r.highBy === "player" ? `${r.high}! Anyone else?` : `${r.high}! Do I hear ${r.high + r.step}?`);
    } catch { /* keep going */ }
    callStage.current = 0;
    deadline.current = Date.now() + ROUND_SECONDS * 1000;
    setBusy(false);
  }

  function openDoor() {
    setLockCut(true);
    sfx.whoosh();
    later(() => { setDoor(0); setPhase("open"); }, 350);
  }

  // Opening: everything comes out one by one.
  useEffect(() => {
    if (phase !== "open" || !result) return;
    if (shown >= result.items.length) { if (result.won) (result.total >= result.price ? sfx.win : sfx.lose)(); return; }
    const t = setTimeout(() => { setShown((s) => s + 1); const it = result.items[shown]; if (it.jackpot) { sfx.win(); setJackpot(it); } else (it.junk ? sfx.buzzer : sfx.pop)(); }, shown === 0 ? 1100 : 550);
    return () => clearTimeout(t);
  }, [phase, result, shown]);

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
    if (result?.won) {
      const kept = keptIdx.map((i) => result.items[i]);
      onLot({ won: true, price: result.price, kept, yardCash });
      setVanLeft((v) => v - kept.length);
      if (yardCash > 0) sfx.coin();
    }
    if (lotNo < LOTS) startLot(lotNo + 1); else onDone();
  }

  const moodFor = (key: string): Mood => {
    if (phase === "open" || phase === "sold") return result?.winner === key ? "happy" : "annoyed";
    if (folded[key]) return "annoyed";
    if (highBy === key) return "smug";
    if (highBy === "player") return key === "bruno" ? "angry" : "thinking";
    return "neutral";
  };

  const canBid = phase === "bidding" && !busy && highBy !== "player" && cash >= high + step;
  const bidding = phase === "inspect" || phase === "war" || phase === "bidding";
  const totalSeconds = phase === "inspect" ? INSPECT_SECONDS : ROUND_SECONDS;

  if (phase === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 py-24">
        <LotDots order={order} lotNo={lotNo} />
        <div className="text-7xl animate-gavel origin-bottom-right">🔨</div>
        <p className="text-amber-200 text-sm font-bold">The auctioneer is walking to container {lotNo} of {LOTS}…</p>
      </div>
    );
  }
  if (phase === "error" || !data) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <div className="text-6xl">📦</div>
        <p>This container couldn&apos;t be auctioned.</p>
        <button className="btn-primary" onClick={() => (lotNo < LOTS ? startLot(lotNo + 1) : onDone())}>{lotNo < LOTS ? "➡️ Next container" : "🔑 Open the shop"}</button>
      </div>
    );
  }

  const callText = phase === "inspect" ? `🔍 ${Math.ceil(timeLeft)}s to inspect! Tap the items to check them.`
    : phase === "open" ? (result?.won ? "Let's see what you got!" : `Let's see what ${nameOf(result?.winner ?? "")} got…`) : call;

  return (
    <div className="flex flex-col gap-2.5 animate-pop">
      <div className="flex items-center justify-between">
        <LotDots order={order} lotNo={lotNo} />
        <span className="font-display text-amber-200 text-lg drop-shadow">{box.name}</span>
      </div>

      <Stage
        box={box} slots={data.slots} door={door} phase={phase} lotNo={lotNo}
        inspected={inspected} inspecting={inspecting} onInspect={inspectItem}
        flashes={flashes} flashMode={flashMode} onShine={shine}
        items={phase === "open" && result ? result.items : null} shown={shown}
        locked={phase === "sold" && !lockCut}
        rivals={rivals} highBy={highBy} high={high} shouts={bidding ? shouts : {}} folded={bidding ? folded : {}} bump={bump} moodFor={moodFor}
        winner={result?.winner ?? null} call={callText} timeLeft={timeLeft} totalSeconds={totalSeconds} frozen={frozen} busy={busy}
      />

      {phase === "sold" && result?.won && !lockCut && (
        <button className="btn-go animate-pop mx-auto" onClick={openDoor}>✂️ Cut the lock and open it!</button>
      )}
      {phase === "sold" && !result?.won && <p className="text-center text-sm font-bold text-amber-100 drop-shadow">{nameOf(result?.winner ?? "")} is cutting the lock…</p>}

      {jackpot && (
        <div className="relative rounded-3xl border-[3px] border-stone-900 p-3 text-center animate-pop overflow-hidden" style={{ background: result?.won ? "radial-gradient(circle at 50% 30%, #fff7c2, #fbbf24 45%, #b45309)" : "radial-gradient(circle at 50% 30%, #e7e5e4, #a8a29e 50%, #57534e)" }}>
          <div className="absolute inset-0 pointer-events-none text-2xl">
            {result?.won && Array.from({ length: 10 }, (_, i) => <span key={i} className="absolute animate-float-up" style={{ left: `${8 + i * 9}%`, top: `${30 + (i % 3) * 20}%`, animationDelay: `${i * 0.12}s` }}>{i % 2 ? "✨" : "💰"}</span>)}
          </div>
          <p className="game-title text-4xl">{result?.won ? "💎 JACKPOT!" : "💔 Missed a jackpot!"}</p>
          <ItemArt emoji={jackpot.emoji} className="w-24 h-24 mx-auto my-1 text-6xl animate-bob" />
          <p className="font-black text-stone-900">{jackpot.name}</p>
          <p className="game-num text-2xl text-emerald-900">💰 {fmt(jackpot.trueValue)}</p>
        </div>
      )}

      {/* LEAVE · power-ups · BID */}
      {bidding && (
        <>
          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
            <button className="h-[68px] rounded-2xl border-[4px] border-stone-900 bg-gradient-to-b from-rose-400 to-rose-700 text-white shadow-[0_5px_0_#1c1917] active:translate-y-1 active:shadow-none transition disabled:opacity-40 disabled:saturate-50"
              disabled={phase !== "bidding" || busy || highBy === "player"} onClick={() => { sfx.tap(); settle(); }}>
              <span className="block font-display text-2xl leading-none drop-shadow-[0_2px_0_#1c1917]">LEAVE</span>
              <span className="text-[10px] font-black opacity-90">drop out</span>
            </button>
            <PowerBar compact powers={powers} where="auction" onUse={usePower} disabled={busy || phase === "war"}
              used={{ flash: flashMode || Object.keys(flashes).length >= 2 || data.slots.every((s, i) => s.visible || flashes[i]), freeze: phase !== "bidding" }} />
            <button className="h-[68px] rounded-2xl border-[4px] border-stone-900 bg-gradient-to-b from-lime-300 to-emerald-600 text-stone-900 shadow-[0_5px_0_#1c1917] active:translate-y-1 active:shadow-none transition disabled:opacity-40 disabled:saturate-50"
              disabled={!canBid} onClick={() => bid(high + step)}>
              <span className="block font-display text-3xl leading-none text-white drop-shadow-[0_2px_0_#1c1917]">BID</span>
              <span className="text-[11px] font-black">{phase === "inspect" || phase === "war" ? "get ready…" : highBy === "player" ? "you're winning!" : cash < high + step ? "not enough cash" : `💰 ${fmt(high + step)}`}</span>
            </button>
          </div>
          {flashMode && <p className="text-center text-sm font-black text-yellow-200 animate-pulse -mt-1">🔦 Tap a sealed box to shine your light inside</p>}
          {Object.keys(flashes).length > 0 && (
            <div className="flex flex-col gap-1">
              {Object.entries(flashes).map(([i, f]) => (
                <div key={i} className="rounded-lg bg-yellow-100 text-stone-900 text-[11px] font-bold leading-snug px-2 py-1 border-2 border-stone-900 animate-pop">
                  🔦 Box {Number(i) + 1}: {f.glimpse}. <i className="font-semibold">&ldquo;{f.clue}&rdquo;</i>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* After the reveal */}
      {phase === "open" && result && shown >= result.items.length && (
        <div className="flex flex-col gap-3 animate-pop">
          <div className={`rounded-2xl p-3 text-center ${result.won ? (result.total >= result.price ? "bg-emerald-500/90 text-emerald-950" : "bg-rose-500/90 text-white") : "bg-black/40"}`}>
            {result.won ? (
              <>
                <p className="text-2xl font-black">{result.total >= result.price ? "🎉 Great container!" : "😬 You overpaid!"}</p>
                <p className="text-sm font-bold">Paid 💰{fmt(result.price)} · Worth 💰{fmt(result.total)} · {result.total >= result.price ? "+" : ""}{fmt(result.total - result.price)}</p>
              </>
            ) : (
              <>
                <p className="text-xl font-black">{nameOf(result.winner)} won it for 💰{fmt(result.price)}</p>
                <p className="text-sm">{result.total >= result.price ? "😩 It was worth " : "😅 Lucky escape. It was only worth "}💰{fmt(result.total)}</p>
              </>
            )}
          </div>

          {result.won ? (
            <div className="panel bg-gradient-to-b from-stone-800 to-stone-900 p-3 flex flex-col gap-2">
              <p className="font-display text-amber-200 text-lg text-center">🚐 Load your van</p>
              <p className="text-xs text-amber-50/90 text-center -mt-1">
                {vanLeft > 0 ? <>Tap up to <b>{vanLeft}</b> item{vanLeft === 1 ? "" : "s"} to sell in your shop. The yard buys the rest now for {Math.round(YARD_RATE * 100)}% of value.</> : <>Your van is full for today. The yard buys everything for {Math.round(YARD_RATE * 100)}% of value.</>}
              </p>
              <div className={`grid gap-2 ${result.items.length >= 6 ? "grid-cols-4" : "grid-cols-3"}`}>
                {result.items.map((it, i) => {
                  const r = rarityFor(it.trueValue);
                  const on = !!keep[i];
                  return (
                    <button key={i} onClick={() => toggleKeep(i)} disabled={it.junk}
                      className={`relative rounded-2xl p-1.5 pt-2.5 text-center transition active:scale-90 ${it.junk ? "bg-stone-600 text-stone-200 ring-[3px] ring-stone-900 opacity-80" : `rarity-${r} text-stone-900`} ${on ? "ring-[4px] ring-emerald-400 scale-105" : ""}`}>
                      {!it.junk && <span className={`absolute -top-2 left-1/2 -translate-x-1/2 font-display text-[8px] px-1 rounded border-2 border-stone-900 ${RARITY_LABEL[r].color}`}>{RARITY_LABEL[r].text}</span>}
                      {on && <span className="absolute -top-2 -right-1 text-lg animate-pop">🚐</span>}
                      <ItemArt emoji={it.emoji} className="w-11 h-11 mx-auto text-3xl" />
                      <div className="text-[9px] font-bold leading-tight mt-0.5 line-clamp-2">{it.name}</div>
                      <div className={`text-sm game-num ${it.junk ? "text-rose-300" : "text-emerald-800"}`}>{it.junk ? "JUNK" : fmt(it.trueValue)}</div>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-sm font-black text-amber-100 px-1">
                <span>🚐 Taking {keptIdx.length}</span>
                <span>🏷️ Yard pays 💰{fmt(yardCash)}</span>
              </div>
              <button className="btn-primary" onClick={next}>{lotNo < LOTS ? `✅ Load van · next container (${lotNo + 1}/${LOTS})` : "✅ Load van · open the shop"}</button>
            </div>
          ) : (
            <>
              <div className={`grid gap-2 ${result.items.length >= 6 ? "grid-cols-4" : "grid-cols-3"}`}>
                {result.items.map((it, i) => (
                  <div key={i} className={`rounded-2xl p-1.5 text-center ${it.junk ? "bg-stone-600 text-stone-200" : `rarity-${rarityFor(it.trueValue)} text-stone-900`}`}>
                    <ItemArt emoji={it.emoji} className="w-10 h-10 mx-auto text-3xl" />
                    <div className="text-[9px] font-bold leading-tight line-clamp-2">{it.name}</div>
                    <div className="text-xs game-num">{it.junk ? "JUNK" : fmt(it.trueValue)}</div>
                  </div>
                ))}
              </div>
              <button className="btn-primary" onClick={next}>{lotNo < LOTS ? `➡️ Next container (${lotNo + 1}/${LOTS})` : "🔑 Open the shop"}</button>
            </>
          )}
        </div>
      )}

      {ai && renderThinking("Auctioneer AI set the rivals", ai)}
    </div>
  );
}

// "1 · 2 · 3" progress through today's three containers.
function LotDots({ order, lotNo }: { order: ContainerKey[]; lotNo: number }) {
  return (
    <div className="flex gap-1.5">
      {order.map((k, i) => (
        <div key={k} className={`w-9 h-9 rounded-lg border-[3px] border-stone-900 bg-cover bg-center relative transition ${i + 1 === lotNo ? "scale-110 ring-2 ring-yellow-300" : i + 1 < lotNo ? "opacity-40 grayscale" : "opacity-80"}`} style={{ backgroundImage: `url(${CONTAINERS[k].door})` }}>
          <span className="absolute -bottom-1.5 -right-1.5 bg-stone-900 text-amber-300 text-[9px] font-black rounded px-1">{i + 1}</span>
        </div>
      ))}
    </div>
  );
}

// THE STAGE: you stand inside the container. Bidders down the left (with YOU at the bottom),
// the auctioneer calling prices top right, items on the floor: things in the open at the front
// (tap to inspect during the 5-second look) and sealed mystery boxes stacked at the back.
function Stage({ box, slots, door, phase, lotNo, inspected, inspecting, onInspect, flashes, flashMode, onShine, items, shown, locked,
  rivals, highBy, high, shouts, folded, bump, moodFor, winner, call, timeLeft, totalSeconds, frozen, busy }: {
  box: ContainerType; slots: Slot[]; door: number; phase: string; lotNo: number;
  inspected: Record<number, boolean>; inspecting: number | null; onInspect: (i: number) => void;
  flashes: Record<number, { glimpse: string; clue: string }>; flashMode: boolean; onShine: (i: number) => void;
  items: CrateItem[] | null; shown: number; locked: boolean;
  rivals: RivalPublic[]; highBy: string; high: number; shouts: Record<string, string>; folded: Record<string, boolean>; bump: number;
  moodFor: (k: string) => Mood; winner: string | null; call: string; timeLeft: number; totalSeconds: number; frozen: boolean; busy: boolean;
}) {
  const open = phase === "open";
  const live = phase === "inspect" || phase === "bidding";
  const back = slots.map((s, i) => ({ s, i })).filter((x) => !x.s.visible);
  const front = slots.map((s, i) => ({ s, i })).filter((x) => x.s.visible);
  const pct = live ? Math.min(1, timeLeft / totalSeconds) : phase === "war" ? 1 : 0;
  const leader = (k: string) => (phase === "sold" || open ? winner === k : highBy === k);

  const renderSlot = (s: Slot, i: number, big: boolean) => {
    const item = items?.[i];
    const revealed = !!item && i < shown;
    const shineable = flashMode && !s.visible && !flashes[i] && !open;
    const lit = !!flashes[i];
    const size = big ? "w-[60px] h-[60px] text-4xl" : "w-11 h-11 text-3xl";
    return (
      <button key={i} type="button" onClick={() => (s.visible ? onInspect(i) : onShine(i))}
        disabled={!(shineable || (s.visible && phase === "inspect" && !inspected[i]))}
        className={`relative flex flex-col items-center justify-end rounded-xl transition ${shineable ? "ring-[3px] ring-yellow-300 animate-pulse" : ""} ${s.visible && phase === "inspect" && !inspected[i] && inspecting !== i ? "ring-2 ring-white/80 bg-white/15 animate-pulse" : ""}`}>
        {revealed ? (
          <ItemArt emoji={item!.emoji} className={`${size} animate-pop`} />
        ) : s.visible ? (
          <ItemArt emoji={s.emoji!} className={`${size} ${inspecting === i ? "animate-shake" : ""}`} />
        ) : (
          <span className="relative text-[42px] leading-none" style={{ filter: lit ? "brightness(1.05) sepia(0.4)" : "brightness(0.7) saturate(0.7)" }}>
            📦<span className="absolute inset-0 flex items-center justify-center text-lg font-black text-white drop-shadow">{lit ? "💡" : "?"}</span>
          </span>
        )}
        {!open && s.visible && (
          <span className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-1 text-[10px] font-black border-2 border-stone-900 ${inspected[i] ? "bg-emerald-300 text-stone-900" : inspecting === i ? "bg-white text-stone-900" : "bg-stone-900/80 text-white"}`}>
            {inspected[i] ? `💰${fmt(s.low!)}–${fmt(s.high!)}` : inspecting === i ? "🔍…" : phase === "inspect" ? "🔍 tap" : "?"}
          </span>
        )}
        {!open && lit && <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] font-black rounded px-1 bg-yellow-200 text-stone-900 border-2 border-stone-900">Box {i + 1}</span>}
      </button>
    );
  };

  return (
    <div className={`relative h-[440px] rounded-3xl border-[4px] border-stone-900 overflow-hidden shadow-[0_6px_0_#1c1917] ${phase === "sold" ? "animate-shake" : ""}`}
      style={{ backgroundImage: "url(/scenes/storage-inside.jpg)", backgroundSize: "cover", backgroundPosition: "center 60%" }}>
      <div className={`absolute inset-0 transition-opacity duration-1000 ${open ? "opacity-10" : "opacity-35"}`} style={{ background: "#120a04" }} />
      <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.45), transparent)" }} />

      {/* Container frame along the top, with the lot plate */}
      <div className="absolute inset-x-0 top-0 h-10 z-40 border-b-[4px] border-stone-900" style={{ background: `linear-gradient(180deg,${box.frame[0]},${box.frame[1]})` }}>
        <div className="absolute left-1/2 -translate-x-1/2 top-1 px-4 py-0.5 rounded-lg bg-stone-900 border-2 border-stone-600 font-display text-xl text-amber-300 leading-tight">{lotNo}/3</div>
        <span className="absolute left-2 top-2.5 text-[9px] font-black text-white/90 drop-shadow">{box.plate}</span>
      </div>
      {/* Time bar */}
      <div className="absolute inset-x-0 top-10 h-2 z-40 bg-black/50">
        <div className={`h-full transition-[width] duration-100 ${frozen ? "bg-sky-300" : phase === "inspect" ? "bg-indigo-300" : timeLeft <= 2 ? "bg-rose-500" : timeLeft <= 4 ? "bg-amber-400" : "bg-lime-400"}`} style={{ width: `${pct * 100}%` }} />
      </div>

      {/* The roll-up door */}
      <div className="absolute inset-x-0 top-10 z-30 transition-[height] duration-[1000ms] ease-in-out pointer-events-none"
        style={{ height: `calc(${door}% - ${door * 0.4}px)`, backgroundImage: `url(${box.door})`, backgroundSize: "100% auto", backgroundPosition: "center bottom", boxShadow: "0 6px 10px rgba(0,0,0,0.7)" }}>
        {locked && door >= 100 && <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-5xl animate-pop drop-shadow">🔒</div>}
      </div>

      {/* Bidders down the left */}
      <div className="absolute left-2 top-[118px] bottom-3 z-40 flex flex-col justify-between w-[76px]">
        {rivals.map((r) => (
          <div key={r.key} className="relative">
            <div className={`rounded-2xl border-[3px] border-stone-900 overflow-hidden transition ${leader(r.key) ? "bg-gradient-to-b from-amber-300 to-orange-500 scale-105" : "bg-gradient-to-b from-slate-600 to-slate-800"} ${folded[r.key] ? "opacity-50 grayscale" : ""}`}>
              <div className="h-[52px] flex items-end justify-center"><Face k={r.look} mood={moodFor(r.key)} size={50} /></div>
              <div className="bg-stone-900 text-center text-[9px] font-black text-amber-100 truncate px-0.5">{leader(r.key) && high ? `💰${fmt(high)}` : r.name}</div>
            </div>
            {winner === r.key && <span className="absolute -top-2 -left-1 text-xl">👑</span>}
            {shouts[r.key] && (
              <div key={shouts[r.key] + bump} className="absolute left-full ml-2.5 top-2 z-50 animate-pop">
                <div className="relative rounded-xl bg-white border-[3px] border-stone-900 px-2 py-1 text-sm font-black text-stone-900 whitespace-nowrap shadow-[0_3px_0_#1c1917]">
                  {shouts[r.key]}
                  <span className="absolute -left-[9px] top-2.5 w-3 h-3 bg-white border-l-[3px] border-b-[3px] border-stone-900 rotate-45" />
                </div>
              </div>
            )}
          </div>
        ))}
        <div className={`rounded-2xl border-[3px] border-stone-900 h-[70px] flex flex-col items-center justify-center transition ${leader("player") ? "bg-gradient-to-b from-lime-300 to-emerald-600 scale-105" : "bg-gradient-to-b from-emerald-800 to-emerald-950"}`}>
          <span className="text-2xl leading-none">🙋</span>
          <span className="font-display text-xl text-yellow-300 -rotate-6 leading-none drop-shadow-[0_2px_0_#1c1917]">YOU</span>
          {leader("player") && high > 0 && <span className="text-[9px] font-black text-stone-900">💰{fmt(high)}</span>}
        </div>
      </div>

      {/* The auctioneer's call: a banner across the top, with the clock on the left */}
      <div className="absolute left-2 right-2 top-[56px] z-40 flex items-center gap-1.5">
        <div className={`shrink-0 w-11 h-11 rounded-full border-[3px] border-stone-900 flex items-center justify-center font-display text-xl ${!live || busy ? "bg-stone-800 text-amber-200" : phase === "inspect" ? "bg-indigo-300 text-stone-900" : timeLeft <= 2 ? "bg-rose-500 text-white animate-pulse" : "bg-amber-300 text-stone-900"}`}>
          {live && !busy ? Math.ceil(timeLeft) : "🔨"}
        </div>
        <div key={call} className="relative flex-1 min-w-0 rounded-2xl bg-white border-[3px] border-stone-900 px-2.5 py-1 min-h-[46px] flex items-center text-[14px] font-black leading-tight text-stone-900 shadow-[0_3px_0_#1c1917] animate-pop">
          {call}
          <span className="absolute -right-[9px] top-3.5 w-3 h-3 bg-white border-r-[3px] border-t-[3px] border-stone-900 rotate-45" />
        </div>
        <div className="shrink-0 w-12 h-12 rounded-full border-[3px] border-stone-900 bg-amber-200 overflow-hidden flex items-end justify-center"><Face k="auctioneer" mood={phase === "sold" ? "smug" : "happy"} size={48} /></div>
      </div>

      {/* Items on the floor: sealed boxes at the back, things in the open at the front */}
      <div className="absolute left-[90px] right-2 bottom-3 z-20 flex flex-col gap-4">
        <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-1">{back.map(({ s, i }) => renderSlot(s, i, false))}</div>
        <div className="flex flex-wrap justify-around gap-x-1 gap-y-4 px-1">{front.map(({ s, i }) => renderSlot(s, i, true))}</div>
      </div>

      {phase === "sold" && (
        <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
          <div className="stamp text-amber-300 border-amber-300 bg-black/60 text-5xl">SOLD!</div>
        </div>
      )}
    </div>
  );
}
