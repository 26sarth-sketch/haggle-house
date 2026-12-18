"use client";
// THE END OF A RUN: crown or no crown, the score counts up, your shop gains XP, and you can go again.
import { useEffect, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Screen from "./ui/Screen";
import { Burst, Round } from "./ui/Fx";
import { CountUp } from "./ui/CrateReveal";
import { Overlay, Panel } from "./ui/Popup";
import { unlockedBetween } from "./Cosmetics";
import type { ShareData } from "./ui/ShareCard";
import { levelFor, levelProgress, nextLevel, type XpBreakdown } from "@/lib/levels";
import type { Run } from "@/lib/progress";
import { sfx } from "@/lib/sound";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
export interface XpGain { before: number; after: number; parts: XpBreakdown[] }

export default function GameOver({ ask, won, busted, score, best, stats, xpGain, player, day, board, onFeedback, onShare, onReplay, onHome }: {
  ask: boolean; won: boolean; busted: boolean; score: number; best: number; stats: { fakesBought: number; fakesSpotted: number; deals: number }; xpGain: XpGain | null; player: string; day: number; board: Run[];
  onFeedback: (f: { rating: number; fun: string; issue: string }) => Promise<unknown>; onShare: (d: ShareData) => void; onReplay: () => void; onHome: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [pop, setPop] = useState<"board" | "rate" | null>(null);
  const [sent, setSent] = useState(false);
  const newBest = score > 0 && score >= best;
  // The feedback survey's only automatic moment: once the score has counted up (later if a new rank is being celebrated).
  const rankUp = !!xpGain && levelFor(xpGain.after).level > levelFor(xpGain.before).level;
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setPop((p) => p ?? "rate"), rankUp ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [ask, rankUp]);
  const share = () => { sfx.tap(); onShare({
    kicker: won ? "I saved the shop!" : busted ? `Busted on level ${day}` : "I lost money!", headline: fmt(score), good: won, icon: won ? "🏆" : busted ? "🚔" : "📉", player,
    caption: `${stats.deals} deals, ${stats.fakesSpotted} fakes spotted`,
    text: `${won ? "I saved the pawn shop" : busted ? `I got busted on level ${day}` : "I lost money"} with a score of ${fmt(score)} in Haggle House! Can you beat me?\n${window.location.origin}`,
  }); };
  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Game over" className="!bg-transparent">
        {(c) => {
          const top = (
            <>
              <motion.div initial={{ y: -420, rotate: 160 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 120, damping: 12 }}>{won ? <ItemArt emoji="👑" style={{ width: 124, height: 124, fontSize: 90 }} /> : <span className="text-[104px] leading-none">{busted ? "🚔" : "📉"}</span>}</motion.div>
              <h2 className="game-title text-[44px] text-center">{won ? "Shop saved!" : busted ? "Too many fakes!" : score > 0 ? "So close!" : "You lost money!"}</h2>
              <div className="relative flex items-center gap-2">{won && <span className="absolute left-1/2 top-1/2"><Burst n={28} spread={240} drop={480} size={36} /></span>}<span className="text-[54px] leading-none">⭐</span><span className={`big-num !text-[84px] ${score >= 0 ? "text-yellow-200" : "text-rose-300"}`}><CountUp value={score} ms={1400} /></span></div>
              {best > 0 && <span className={`font-display text-[22px] ${newBest ? "combo animate-bob" : "on-scene !font-normal"}`}>{newBest ? "New best!" : `Best ${fmt(best)}`}</span>}
            </>
          );
          const rest = (
            <>
              <div className="flex gap-6">
                {[["🤝", stats.deals, "deals"], ["🕵️", stats.fakesSpotted, "fakes spotted"], ["💔", stats.fakesBought, "fakes bought"]].map(([i, n, l]) => <span key={l} aria-label={`${n} ${l}`} className="flex items-center gap-1.5"><span className="text-[38px] leading-none">{i}</span><span className="big-num !text-[36px]">{n}</span></span>)}
              </div>
              {xpGain && <XpBar gain={xpGain} />}
              <div className="flex flex-col items-center">
                <span className="on-scene font-display !font-normal text-[18px]">{sent ? "Thanks!" : "How was it?"}</span>
                <div className="flex gap-1" role="radiogroup" aria-label="Rate the game">
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={sent} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => { sfx.pop(); setRating(n); setPop("rate"); }} className={`text-[38px] leading-none p-0.5 transition ${n <= rating ? "animate-boing" : "opacity-45 grayscale"}`}>⭐</button>)}
                </div>
              </div>
            </>
          );
          return (
            <>
              <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.55), rgba(15,9,6,0.3) 40%, rgba(15,9,6,0.88))" }} />
              {c.tall ? <div className="absolute inset-x-0 flex flex-col items-center justify-evenly" style={{ top: 14 + c.top, bottom: 142 + c.bottom }}><div className="flex flex-col items-center gap-1">{top}</div>{rest}</div>
                : <><div className="absolute flex flex-col items-center justify-center" style={{ left: 10 + c.left, width: c.W * 0.46, top: c.top, bottom: c.bottom }}>{top}</div><div className="absolute flex flex-col items-center justify-evenly" style={{ right: 10 + c.right, width: c.W * 0.5, top: 16 + c.top, bottom: 136 + c.bottom }}>{rest}</div></>}
              <div className="absolute flex items-center justify-center gap-4 z-40" style={c.tall ? { left: 0, width: c.W, bottom: 18 + c.bottom } : { right: 10 + c.right, width: c.W * 0.5, bottom: 16 + c.bottom }}>
                <Round icon="🏠" label="Home" tone="cream" size={64} onClick={() => { sfx.tap(); onHome(); }} />
                <Round icon="🏆" label="Top runs" tone="cream" size={64} onClick={() => { sfx.tap(); setPop("board"); }} />
                <Round icon="🔁" label="Play again" tone="green" size={108} className="animate-bob" onClick={() => { sfx.register(); onReplay(); }} />
                <Round icon="📸" label="Share my run" tone="gold" size={64} onClick={share} />
              </div>
            </>
          );
        }}
      </Screen>
      {pop === "board" && <Overlay><Panel title="Top runs"><Board board={board} now /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setPop(null); }}>Close</button></Overlay>}
      {pop === "rate" && <Rate title="How was your run?" rating={rating} setRating={setRating} onClose={() => setPop(null)} onSend={async (fun, issue) => { await onFeedback({ rating, fun, issue }); setSent(true); setPop(null); }} />}
    </MotionConfig>
  );
}

// Your stars, plus two optional questions. This is the feedback we read to improve the game.
export function Rate({ title = "How's Haggle House so far?", rating, setRating, onSend, onClose }: { title?: string; rating: number; setRating: (n: number) => void; onSend: (fun: string, issue: string) => Promise<void>; onClose: () => void }) {
  const [fun, setFun] = useState("");
  const [issue, setIssue] = useState("");
  const [err, setErr] = useState("");
  const box = "w-full rounded-xl border border-stone-300 bg-white p-2.5 text-base text-stone-900";
  return (
    <Overlay>
      <div className="ticket p-4 flex flex-col gap-2.5">
        <p className="font-display text-[22px] text-stone-900 text-center leading-tight">{title}</p>
        <div className="flex justify-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} stars`} onClick={() => { sfx.pop(); setRating(n); }} className={`text-[40px] leading-none ${n <= rating ? "" : "opacity-30 grayscale"}`}>⭐</button>)}</div>
        <textarea className={box} rows={2} maxLength={500} placeholder="Most fun part?" aria-label="Most fun part?" value={fun} onChange={(e) => setFun(e.target.value)} />
        <textarea className={box} rows={2} maxLength={500} placeholder="Anything confusing or broken?" aria-label="Anything confusing or broken?" value={issue} onChange={(e) => setIssue(e.target.value)} />
        {err && <p className="text-rose-600 text-sm text-center font-semibold">{err}</p>}
      </div>
      <button className="btn-secondary font-display text-lg mt-3" onClick={onClose}>Not now</button>
      <button className="btn-go mt-3" onClick={() => onSend(fun, issue).catch(() => setErr("That didn't send. Try again."))}>Send</button>
    </Overlay>
  );
}

// XP pours into the bar. A new level gets its own moment.
function XpBar({ gain }: { gain: XpGain }) {
  const [shown, setShown] = useState(gain.before);
  const [party, setParty] = useState(false);
  const up = levelFor(gain.after).level > levelFor(gain.before).level, to = levelFor(gain.after);
  useEffect(() => {
    const a = setTimeout(() => setShown(gain.after), 900), b = up ? setTimeout(() => { setParty(true); sfx.win(); }, 2000) : undefined;
    return () => { clearTimeout(a); if (b) clearTimeout(b); };
  }, [gain, up]);
  const now = levelFor(shown), next = nextLevel(shown), styles = unlockedBetween(gain.before, gain.after);
  return (
    <div className="flex items-center gap-2 relative" aria-label={`${gain.after - gain.before} XP earned`}>
      <span className="text-[38px] leading-none">{now.emoji}</span>
      <span className="relative w-[190px]">
        <span className="block h-6 rounded-full border-[3px] border-stone-950 bg-stone-900 overflow-hidden"><span className="block h-full transition-all duration-1000 ease-out" style={{ width: `${Math.round(levelProgress(shown) * 100)}%`, background: "linear-gradient(180deg,#ffe08a,#d0922f)" }} /></span>
        <span className="absolute inset-0 flex items-center justify-center font-display text-[16px] text-white [text-shadow:0_2px_0_#1a0f08,0_0_4px_#1a0f08]">+{fmt(gain.after - gain.before)} XP</span>
      </span>
      <span className={`text-[38px] leading-none ${next ? "opacity-50" : ""}`}>{next?.emoji ?? "👑"}</span>
      {party && (
        <Overlay>
          <button type="button" className="flex flex-col items-center gap-2 text-center" onClick={() => setParty(false)} aria-label="Carry on">
            <span className="relative"><Burst icon="✨" n={20} spread={200} drop={160} size={34} /></span>
            <span className="text-[150px] leading-none spin-in">{to.emoji}</span>
            <span className="game-title text-[46px]">{to.title}</span>
            <span className="font-display text-[22px] text-amber-100">{to.perk}</span>
            {styles.length > 0 && <span className="scrap !text-[16px] mt-2">🎨 New: {styles.map((s) => s.name).join(", ")}</span>}
          </button>
        </Overlay>
      )}
    </div>
  );
}

// Your ten best runs on this phone. With `now`, the run you've just finished is highlighted.
export function Board({ board, now }: { board: Run[]; now?: boolean }) {
  if (!board.length) return <p className="text-center font-bold text-sky-100 py-4">Finish a game to get on the board!</p>;
  const latest = now ? Math.max(...board.map((r) => r.at)) : 0;
  return (
    <ol className="flex flex-col gap-1.5">
      {board.map((r, i) => (
        <li key={r.at} className={`flex items-center gap-2 rounded-xl border border-stone-950/80 px-2 py-1 font-black ${r.at === latest ? "bg-yellow-300 text-stone-900" : "bg-stone-800 text-white"}`}>
          <span className="font-display text-lg w-7 text-center">{i + 1}</span>
          <span className="flex-1 min-w-0 truncate text-[15px]">{r.name}</span>
          <span className="text-[13px] shrink-0">{r.won ? "🏆 Saved" : `💔 Level ${r.day}`}</span>
          <span className="font-display text-lg shrink-0 w-16 text-right">{fmt(r.score)}</span>
        </li>
      ))}
    </ol>
  );
}
