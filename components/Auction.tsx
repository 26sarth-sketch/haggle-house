"use client";
// THE MORNING AUCTION SCREEN: bid against three AI rivals for a mystery crate.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ItemArt } from "./Art";
import Face, { type Mood } from "./Face";
import { AuctionYard } from "./Scenes";
import { RARITY_LABEL, rarityFor } from "@/lib/rarity";
import { sfx } from "@/lib/sound";
import { PowerBar, type PowerKey, type Powers } from "./Powers";
import { CONTAINERS, containersForDay, type ContainerKey, type ContainerType } from "@/lib/game/containers";

interface RivalPublic { key: string; name: string; look: string }
interface CrateItem { name: string; emoji: string; category: string; trueValue: number; junk: boolean; paid: number; itemToken?: string; jackpot?: boolean }
export interface AuctionResult { won: boolean; price: number; items: CrateItem[] }
interface ThinkInfo { reasoning: string; trace: { tool: string; note: string }[]; source: "gemini" | "fallback"; model?: string; ms?: number; error?: string | null; hidden?: boolean }

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const ROUND_SECONDS = 6;

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Auction error");
  return json as T;
}

export default function Auction({ day, seed, sessionId, player, history, cash, demo, renderThinking, onDone, powers, spendPower }: {
  day: number; seed: string; sessionId: string; player: string; history: unknown[]; cash: number; demo: boolean;
  renderThinking: (title: string, info: ThinkInfo) => ReactNode;
  onDone: (r: AuctionResult) => void;
  powers: Powers; spendPower: (k: PowerKey) => boolean;
}) {
  const [phase, setPhase] = useState<"choose" | "loading" | "bidding" | "sold" | "open" | "error">("choose");
  const [container, setContainer] = useState<ContainerType>(CONTAINERS.storage);
  const [label, setLabel] = useState("");
  const [count, setCount] = useState(3);
  const [peek, setPeek] = useState<{ emoji: string; name: string } | null>(null);
  const [rivals, setRivals] = useState<RivalPublic[]>([]);
  const [hype, setHype] = useState("");
  const [high, setHigh] = useState(0);
  const [highBy, setHighBy] = useState("");
  const [step, setStep] = useState(50);
  const [shouts, setShouts] = useState<Record<string, string>>({});
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ won: boolean; winner: string; price: number; total: number; items: CrateItem[]; reasoning: string } | null>(null);
  const [shown, setShown] = useState(0);
  const [ai, setAi] = useState<ThinkInfo | null>(null);
  const [bump, setBump] = useState(0);
  const [peekIdx, setPeekIdx] = useState(0);
  const [door, setDoor] = useState(100); // % of the doorway the roll-up door covers
  const [flashMode, setFlashMode] = useState(false);
  const [flash, setFlash] = useState<{ index: number; glimpse: string; clue: string } | null>(null);
  const [flash2, setFlash2] = useState<{ index: number; glimpse: string; clue: string } | null>(null);
  const [extraFlash, setExtraFlash] = useState(false); // Flashlight+ power-up in use
  const [frozen, setFrozen] = useState(false);
  const [lockCut, setLockCut] = useState(false);
  const [jackpot, setJackpot] = useState<CrateItem | null>(null);
  const tokenRef = useRef("");
  const deadline = useRef<number | null>(null);
  const lastTick = useRef(99);
  const started = useRef(false);

  const settle = useCallback(async () => {
    deadline.current = null;
    setBusy(true);
    try {
      const r = await post<{ won: boolean; winner: string; price: number; total: number; items: CrateItem[]; reasoning: string }>({ mode: "settle", stateToken: tokenRef.current, player, sessionId });
      setResult(r);
      setPhase("sold");
      setFlashMode(false);
      setDoor(100);
      sfx.gavel();
      setAi((a) => (a ? { ...a, reasoning: r.reasoning, hidden: false } : a));
      // You won: you cut the padlock yourself. A rival won: they open it and you see what you missed.
      if (!r.won) setTimeout(() => openDoor(), 1600);
    } catch {
      setPhase("error");
    } finally {
      setBusy(false);
    }
  }, [player, sessionId]);

  function usePower(k: PowerKey) {
    if (phase !== "bidding" || busy) return;
    if (k === "freeze") {
      if (!deadline.current || !spendPower("freeze")) return;
      deadline.current += 5000;
      setFrozen(true); sfx.whoosh();
      setTimeout(() => setFrozen(false), 1500);
    }
    if (k === "flash") {
      if (!flash || flash2 || extraFlash || !spendPower("flash")) return;
      setExtraFlash(true); setFlashMode(true); sfx.tap();
    }
  }

  function openDoor() {
    setLockCut(true);
    sfx.whoosh();
    setTimeout(() => { setDoor(0); setPhase("open"); }, 350);
  }

  async function shine(index: number) {
    const second = extraFlash && !!flash;
    if (!flashMode || (flash && !second) || busy || phase !== "bidding" || index === peekIdx || index === flash?.index) return;
    setFlashMode(false);
    setBusy(true);
    try {
      const r = await post<{ index: number; glimpse: string; clue: string; stateToken: string }>({ mode: "flash", stateToken: tokenRef.current, index, extra: second });
      tokenRef.current = r.stateToken;
      if (second) { setFlash2({ index: r.index, glimpse: r.glimpse, clue: r.clue }); setExtraFlash(false); }
      else setFlash({ index: r.index, glimpse: r.glimpse, clue: r.clue });
      sfx.pop();
    } catch { /* flashlight flickered out: no clue */ }
    finally { setBusy(false); }
  }

  // Start the auction once the player picks a container.
  function begin(key: ContainerKey) {
    if (started.current) return;
    started.current = true;
    setContainer(CONTAINERS[key]);
    setPhase("loading");
    sfx.tap();
    post<{
      label: string; count: number; peek: { emoji: string; name: string }; peekIndex: number; rivals: RivalPublic[]; hype: string;
      high: number; highBy: string; step: number; shout: string; stateToken: string;
      ai: { source: "gemini" | "fallback"; model: string; ms: number; error: string | null; trace: { tool: string; note: string }[] };
    }>({ mode: "start", day, seed, history, player, sessionId, container: key })
      .then((r) => {
        tokenRef.current = r.stateToken;
        setLabel(r.label); setCount(r.count); setPeek(r.peek); setPeekIdx(r.peekIndex ?? 0);
        setRivals(r.rivals); setHype(r.hype);
        setTimeout(() => { setDoor(46); sfx.whoosh(); }, 400); // the door rolls halfway up
        setHigh(r.high); setHighBy(r.highBy); setStep(r.step); setShouts({ [r.highBy]: r.shout });
        setAi({ reasoning: "", trace: r.ai.trace, source: r.ai.source, model: r.ai.model, ms: r.ai.ms, error: r.ai.error, hidden: !demo });
        setPhase("bidding");
        deadline.current = Date.now() + (ROUND_SECONDS + 4) * 1000;
        sfx.gavel();
      })
      .catch(() => setPhase("error"));
  }

  // The countdown: "Going once… going twice… SOLD!"
  useEffect(() => {
    if (phase !== "bidding") return;
    const id = setInterval(() => {
      if (deadline.current == null) return;
      const left = Math.max(0, (deadline.current - Date.now()) / 1000);
      setTimeLeft(left);
      const whole = Math.ceil(left);
      if (whole !== lastTick.current && whole <= 3 && whole > 0) sfx.tick();
      lastTick.current = whole;
      if (left <= 0) settle();
    }, 100);
    return () => clearInterval(id);
  }, [phase, settle]);

  async function bid(amount: number) {
    if (busy || phase !== "bidding") return;
    deadline.current = null; // pause the clock while rivals think
    setBusy(true);
    sfx.bid();
    setHigh(amount); setHighBy("player"); setBump((b) => b + 1);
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
      deadline.current = Date.now() + ROUND_SECONDS * 1000;
    } catch {
      deadline.current = Date.now() + ROUND_SECONDS * 1000;
    } finally {
      setBusy(false);
    }
  }

  // Crate opening: reveal the items one by one.
  useEffect(() => {
    if (phase !== "open" || !result) return;
    if (shown >= result.items.length) { if (result.won) (result.total >= result.price ? sfx.win : sfx.lose)(); return; }
    const t = setTimeout(() => { setShown((s) => s + 1); const it = result.items[shown]; if (it.jackpot) { sfx.win(); setJackpot(it); } else (it.junk ? sfx.buzzer : sfx.pop)(); }, shown === 0 ? 1300 : 700);
    return () => clearTimeout(t);
  }, [phase, result, shown]);

  const moodFor = (key: string): Mood => {
    if (phase === "open" || phase === "sold") return result?.winner === key ? "happy" : "annoyed";
    if (folded[key]) return "annoyed";
    if (highBy === key) return "smug";
    if (highBy === "player") return key === "bruno" ? "angry" : "thinking";
    return "neutral";
  };

  const goingText = timeLeft > 4 ? "Bidding open!" : timeLeft > 2 ? "Going once…" : timeLeft > 0 ? "Going twice…" : "SOLD!";
  const canBid1 = cash >= high + step;
  const canBid2 = cash >= high + step * 3;
  const winnerName = result ? (result.winner === "player" ? "You" : rivals.find((r) => r.key === result.winner)?.name ?? "A rival") : "";

  if (phase === "choose") {
    const offered = containersForDay(seed, day);
    return (
      <div className="flex flex-col gap-3 animate-pop">
        <div className="text-center">
          <h2 className="game-title text-3xl -rotate-1">🔨 Morning Auction</h2>
          <p className="text-sm font-bold text-amber-100 drop-shadow">Pick one to bid on today</p>
        </div>
        {offered.map((k) => {
          const c = CONTAINERS[k];
          const riskColor = { Low: "bg-emerald-400", Medium: "bg-amber-300", High: "bg-orange-400", "Very high": "bg-rose-400" }[c.risk];
          return (
            <button key={k} onClick={() => begin(k)} className="panel !p-0 overflow-hidden flex items-stretch text-left active:scale-95 transition hover:scale-[1.02]">
              <div className="w-28 shrink-0 bg-cover bg-center border-r-[3px] border-stone-900" style={{ backgroundImage: `url(${c.door})` }} />
              <div className="flex-1 p-3 bg-gradient-to-b from-stone-800 to-stone-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-lg text-amber-200">{c.name}</span>
                  <span className={`text-[10px] font-black text-stone-900 px-2 py-0.5 rounded-full whitespace-nowrap border-2 border-stone-900 ${riskColor}`}>{c.risk} risk</span>
                </div>
                <p className="text-xs text-amber-50/90 mt-0.5">{c.tagline}</p>
                <div className="flex gap-3 mt-2 text-xs font-bold text-amber-100">
                  <span>📦 {c.items} items</span>
                  <span>💎 {Math.round(c.jackpot * 100)}% jackpot</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 py-24">
        <div className="text-7xl animate-gavel origin-bottom-right">🔨</div>
        <p className="text-amber-200 text-sm">The auctioneer is heading to the {container.name.toLowerCase()}…</p>
      </div>
    );
  }
  if (phase === "error") {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <div className="text-6xl">📦</div>
        <p>The auction couldn&apos;t start.</p>
        <button className="btn-primary" onClick={() => onDone({ won: false, price: 0, items: [] })}>Skip to the shop</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 animate-pop">
      <div className="text-center">
        <h2 className="game-title text-3xl -rotate-1">🔨 Morning Auction</h2>
      </div>

      <AuctionYard scene={phase === "open" ? "/scenes/storage-inside.jpg" : "/scenes/auction-yard.jpg"}>
      <div className="p-3 flex flex-col gap-2">
      {/* Auctioneer */}
      <div className="flex items-end gap-2">
        <Face k="auctioneer" mood={phase === "bidding" ? "happy" : "smug"} size={64} />
        <div className="flex-1 rounded-2xl rounded-bl-none bg-white text-stone-900 px-3 py-2 text-sm font-semibold shadow">
          {phase === "bidding" ? hype : phase === "sold" ? `SOLD to ${winnerName} for ${fmt(result!.price)}!` : `Let's see what's inside…`}
        </div>
      </div>

      {/* The storage unit */}
      <StorageUnit
        box={container} label={label} count={count} peekIdx={peekIdx} peek={peek} door={door} phase={phase}
        flash={flash} flash2={flash2} flashMode={flashMode} canShineMore={extraFlash} onShine={shine}
        items={phase === "open" && result ? result.items : null} shown={shown}
        locked={phase === "sold" && !lockCut}
      />
      {phase === "sold" && result?.won && !lockCut && (
        <button className="btn-go animate-pop mx-auto" onClick={openDoor}>✂️ Cut the lock and open it!</button>
      )}
      {phase === "sold" && !result?.won && <p className="text-center text-sm font-bold text-amber-100 drop-shadow">{winnerName} is cutting the lock…</p>}
      </div>
      </AuctionYard>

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

      {/* Crate contents after opening */}
      {phase === "open" && result && shown > 0 && (
        <div className={`grid gap-2 ${result.items.length >= 4 ? "grid-cols-4" : result.items.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
          {result.items.map((it, i) => (
            <div key={i} className={`relative rounded-2xl p-2 pt-3 text-center text-stone-900 transition-all duration-500 ${i < shown ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-6 scale-75"} ${it.junk ? "bg-stone-600 text-stone-200 ring-[3px] ring-stone-900" : `rarity-${rarityFor(it.trueValue)}`}`}>
              {!it.junk && <span className={`absolute -top-2 left-1/2 -translate-x-1/2 font-display text-[9px] px-1.5 rounded border-2 border-stone-900 ${RARITY_LABEL[rarityFor(it.trueValue)].color}`}>{RARITY_LABEL[rarityFor(it.trueValue)].text}</span>}
              <ItemArt emoji={it.emoji} className="w-14 h-14 mx-auto text-4xl" />
              <div className={`text-[10px] font-bold leading-tight mt-1 ${it.junk ? "text-stone-300" : ""}`}>{it.name}</div>
              <div className={`text-base game-num ${it.junk ? "text-rose-300" : "text-emerald-800"}`}>{it.junk ? "JUNK" : `💰${fmt(it.trueValue)}`}</div>
            </div>
          ))}
        </div>
      )}

      {/* Rivals */}
      <div className="grid grid-cols-3 gap-2">
        {rivals.map((r) => (
          <div key={r.key} className={`relative panel p-2 flex flex-col items-center transition ${highBy === r.key && phase === "bidding" ? "bg-gradient-to-b from-rose-700 to-rose-900 scale-105" : "bg-gradient-to-b from-stone-700 to-stone-800"} ${folded[r.key] && phase === "bidding" ? "opacity-50 grayscale" : ""}`}>
            {shouts[r.key] && phase === "bidding" && (
              <div key={shouts[r.key] + bump} className="absolute -top-3 left-0 right-0 mx-auto w-fit max-w-full z-10 truncate rounded-full bg-white text-stone-900 text-[10px] font-black px-2 py-0.5 shadow animate-pop">{shouts[r.key]}</div>
            )}
            <Face k={r.look} mood={moodFor(r.key)} size={58} />
            <span className="font-display text-xs text-amber-100">{r.name}</span>
            {result?.winner === r.key && <span className="absolute top-1 right-1 text-lg">👑</span>}
          </div>
        ))}
      </div>

      {phase === "bidding" && (
        <>
          {/* High bid and countdown */}
          <div className={`relative panel !rounded-3xl p-3 flex items-center gap-3 transition-colors ${frozen ? "bg-gradient-to-b from-sky-300 to-sky-600" : "bg-gradient-to-b from-stone-800 to-stone-900"}`}>
            {frozen && <span className="absolute right-3 top-2 text-2xl animate-pop">🧊 +5s</span>}
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 36 36" className="w-16 h-16 -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3.5" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke={timeLeft > 2 ? "#fbbf24" : "#f43f5e"} strokeWidth="3.5" strokeLinecap="round"
                  strokeDasharray={`${(Math.min(timeLeft, ROUND_SECONDS) / ROUND_SECONDS) * 97.4} 97.4`} />
              </svg>
              <span className={`absolute inset-0 flex items-center justify-center text-xl font-black ${timeLeft <= 2 ? "text-rose-400 animate-pulse" : ""}`}>{busy ? "…" : Math.ceil(timeLeft)}</span>
            </div>
            <div className="flex-1">
              <p className={`text-xs font-black ${timeLeft <= 4 ? "text-rose-300" : "text-amber-300"}`}>{busy ? "Rivals thinking…" : goingText}</p>
              <p key={bump} className="text-4xl game-num animate-pop">💰 {fmt(high)}</p>
              <p className="text-xs text-amber-200">High bid: <b>{highBy === "player" ? "YOU 🙌" : rivals.find((r) => r.key === highBy)?.name}</b></p>
            </div>
          </div>

          <button
            className={`rounded-2xl border-[3px] border-stone-900 px-3 py-2 text-sm font-black flex items-center justify-center gap-2 transition ${flashMode ? "bg-yellow-200 text-stone-900 animate-pulse" : flash ? "bg-stone-700 text-stone-400" : flashMode ? "bg-yellow-200 text-stone-900 animate-pulse" : "bg-stone-900 text-yellow-200"}`}
            disabled={(!!flash && !extraFlash) || busy}
            onClick={() => { sfx.tap(); setFlashMode((m) => !m); }}
          >
            🔦 {flashMode ? "Tap a dark box to shine on it" : flash ? "Flashlight used" : "Use your flashlight (1 left)"}
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-icon bg-emerald-400 text-emerald-950" disabled={busy || highBy === "player" || !canBid1} onClick={() => bid(high + step)}>
              <span className="text-xl">✋</span>Bid {fmt(high + step)}
            </button>
            <button className="btn-icon bg-amber-300 text-stone-900" disabled={busy || highBy === "player" || !canBid2} onClick={() => bid(high + step * 3)}>
              <span className="text-xl">💪</span>Jump {fmt(high + step * 3)}
            </button>
            <button className="btn-icon bg-stone-300 text-stone-800" disabled={busy} onClick={settle}>
              <span className="text-xl">🙅</span>{highBy === "player" ? "Hold" : "Let go"}
            </button>
          </div>
          <PowerBar powers={powers} where="auction" onUse={usePower} disabled={busy} used={{ flash: !flash || !!flash2 || extraFlash }} />
          
        </>
      )}

      {phase === "open" && result && shown >= result.items.length && (
        <div className="flex flex-col gap-3 animate-pop">
          <div className={`rounded-2xl p-3 text-center ${result.won ? (result.total >= result.price ? "bg-emerald-500/90 text-emerald-950" : "bg-rose-500/90 text-white") : "bg-black/40"}`}>
            {result.won ? (
              <>
                <p className="text-2xl font-black">{result.total >= result.price ? "🎉 Great crate!" : "😬 You overpaid!"}</p>
                <p className="text-sm font-bold">Paid 💰{fmt(result.price)} · Worth 💰{fmt(result.total)} · {result.total >= result.price ? "+" : ""}{fmt(result.total - result.price)}</p>
              </>
            ) : (
              <>
                <p className="text-xl font-black">{winnerName} won it for 💰{fmt(result.price)}</p>
                <p className="text-sm">{result.total >= result.price ? "😩 It was worth " : "😅 Lucky escape. It was only worth "}💰{fmt(result.total)}</p>
              </>
            )}
          </div>
          <button className="btn-primary" onClick={() => onDone({ won: result.won, price: result.price, items: result.items })}>🔑 Open the shop</button>
        </div>
      )}

      {ai && renderThinking("Auctioneer AI set the rivals", ai)}
    </div>
  );
}


// A storage unit with a roll-up door. Before the auction you can only see in from the
// doorway: one item is visible, the rest are dark boxes you can shine a flashlight on.
function StorageUnit({ box, label, count, peekIdx, peek, door, phase, flash, flash2, flashMode, canShineMore, onShine, items, shown, locked }: {
  box: ContainerType; label: string; count: number; peekIdx: number; peek: { emoji: string; name: string } | null; door: number; phase: string;
  flash: { index: number; glimpse: string; clue: string } | null; flash2: { index: number; glimpse: string; clue: string } | null;
  flashMode: boolean; canShineMore: boolean; onShine: (i: number) => void;
  items: CrateItem[] | null; shown: number; locked: boolean;
}) {
  const unitNo = 10 + (label.length * 7) % 80;
  const open = phase === "open";
  return (
    <div className={`relative mx-auto w-full max-w-[330px] ${phase === "sold" ? "animate-shake" : ""}`}>
      {/* Metal frame */}
      <div className="rounded-t-lg p-2 pb-0" style={{ background: `linear-gradient(180deg,${box.frame[0]},${box.frame[1]})`, boxShadow: "0 5px 0 rgba(0,0,0,0.45)", border: "3px solid #1c1917" }}>
        <div className="flex items-center justify-between px-1 pb-1">
          <span className="bg-stone-900 text-amber-300 font-display text-xs px-2 rounded">{box.plate} {unitNo}</span>
          <span className="text-[9px] font-black text-white/85 truncate ml-2 drop-shadow">{label.toUpperCase().slice(0, 30)}</span>
        </div>
        {/* Doorway */}
        <div className="relative h-44 overflow-hidden rounded-t-sm border-[3px] border-b-0 border-stone-900" style={{ backgroundImage: "url(/scenes/storage-inside.jpg)", backgroundSize: "cover", backgroundPosition: "center 62%" }}>
          {/* Darkness until the door is fully open */}
          <div className={`absolute inset-0 transition-opacity duration-1000 ${open ? "opacity-25" : "opacity-75"}`} style={{ background: "#0c0805" }} />
          {/* Light floods in when it's fully open */}
          <div className={`absolute inset-0 transition-opacity duration-1000 ${open ? "opacity-100" : "opacity-0"}`} style={{ background: "linear-gradient(180deg, rgba(255,220,150,0.35), rgba(255,200,120,0.08) 60%, transparent)" }} />
          {/* The lot */}
          <div className="absolute inset-x-0 bottom-2 flex justify-around items-end px-2">
            {Array.from({ length: count }, (_, i) => {
              const item = items?.[i];
              const revealed = !!item && i < shown;
              const isPeek = i === peekIdx;
              const isFlash = flash?.index === i || flash2?.index === i;
              const canShine = flashMode && (!flash || canShineMore) && !isPeek && !isFlash;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onShine(i)}
                  disabled={!canShine}
                  className={`relative ${count >= 5 ? "w-[19%]" : count === 4 ? "w-[23%]" : count === 2 ? "w-[40%]" : "w-[30%]"} h-20 flex flex-col items-center justify-end rounded-lg transition ${canShine ? "ring-[3px] ring-yellow-300 animate-pulse cursor-pointer" : ""}`}
                >
                  {isFlash && !open && <div className="absolute -inset-3 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(255,240,170,0.55) 0%, rgba(255,240,170,0.15) 45%, transparent 70%)" }} />}
                  {revealed ? (
                    <ItemArt emoji={item!.emoji} className="w-full max-w-16 h-16 text-4xl animate-pop" />
                  ) : isPeek && peek ? (
                    <ItemArt emoji={peek.emoji} className="w-full max-w-16 h-16 text-4xl" style={{ filter: open ? "none" : "brightness(0.7)" }} />
                  ) : (
                    <span className="text-5xl" style={{ filter: isFlash ? "brightness(0.9) sepia(0.6)" : "brightness(0.12)" }}>📦</span>
                  )}
                  {!open && !isPeek && !isFlash && <span className="absolute top-3 text-lg font-black text-white/50">?</span>}
                  {isPeek && !open && <span className="absolute -top-1 text-[9px] font-black bg-black/70 text-amber-200 rounded px-1 max-w-full truncate">👀{count <= 3 ? ` ${peek?.name}` : ""}</span>}
                </button>
              );
            })}
          </div>
          {/* The roll-up door */}
          <div
            className="absolute inset-x-0 top-0 transition-[height] duration-[1200ms] ease-in-out pointer-events-none"
            style={{ height: `${door}%`, backgroundImage: `url(${box.door})`, backgroundSize: "100% auto", backgroundPosition: "center bottom", boxShadow: "0 5px 8px rgba(0,0,0,0.7)" }}
          >
            {locked && door >= 100 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-4xl animate-pop drop-shadow">🔒</div>
            )}
          </div>
          {flash && !open && phase === "bidding" && (
            <div className="absolute top-2 inset-x-2 z-20 flex flex-col gap-1">
              {[flash, flash2].filter(Boolean).map((f) => (
                <div key={f!.index} className="rounded-xl bg-yellow-100 text-stone-900 text-xs font-bold leading-snug px-2 py-1 shadow-lg animate-pop text-center border-2 border-stone-900">
                  🔦 Box {f!.index + 1}: {f!.glimpse}. <i className="font-semibold">&ldquo;{f!.clue}&rdquo;</i>
                </div>
              ))}
            </div>
          )}
          {phase === "sold" && (
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <div className="stamp text-amber-300 border-amber-300 bg-black/60 text-4xl">SOLD!</div>
            </div>
          )}
        </div>
      </div>
      <div className="text-center mt-1 text-[11px] font-black text-amber-100 drop-shadow">
        {open ? "Everything inside:" : `${count} items inside · you can see 1 from the door`}
      </div>
    </div>
  );
}
