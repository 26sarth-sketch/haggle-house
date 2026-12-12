"use client";
// How today's daily crate went: your profit, the story of your bids as coloured squares, and your streak.
import { useEffect, useState } from "react";
import { MARKS, dailyText, untilNextDaily, type DailySave } from "@/lib/progress";
import type { ShareData } from "./ui/ShareCard";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
export function dailyShare(s: DailySave, player: string): ShareData {
  const o = s.last!;
  return {
    kicker: `Daily crate #${o.num}`, good: o.score > 0 || o.dodged, icon: o.won ? "🏆" : o.dodged ? "😅" : "💔",
    headline: o.won ? `${o.score >= 0 ? "+" : "−"}${fmt(Math.abs(o.score))}` : o.dodged ? "Dodged it!" : "Missed it!",
    caption: o.won ? (o.score >= 0 ? "Same crate for everyone. Beat my profit!" : "I overpaid. Can you do better?") : "Same crate for everyone. What would you do?",
    marks: o.marks.map((m) => MARKS[m].color), player, text: dailyText(o, s.streak, window.location.origin),
  };
}

export default function DailyResult({ save, xp, onShare, onHome }: { save: DailySave; xp: number; onShare: () => void; onHome: () => void }) {
  const o = save.last!;
  const [left, setLeft] = useState(untilNextDaily);
  useEffect(() => { const t = setInterval(() => setLeft(untilNextDaily()), 20_000); return () => clearInterval(t); }, []);
  return (
    <div className="flex flex-col gap-3 py-4 wide:py-1 animate-pop">
      <div className="text-center">
        <div className="text-[84px] wide:text-5xl leading-none">{o.won ? (o.score >= 0 ? "🏆" : "💸") : o.dodged ? "😅" : "💔"}</div>
        <p className="on-scene text-base uppercase tracking-[0.15em] mt-1">Daily crate #{o.num}</p>
        <h2 className="game-title text-4xl">{o.won ? (o.score >= 0 ? "Crate won!" : "You overpaid!") : o.dodged ? "Smart to walk!" : "You let it go!"}</h2>
      </div>
      <div className="panel bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 py-2 text-center">
        <p className="text-[13px] font-black tracking-widest">PROFIT</p>
        <p className="text-5xl game-num">{o.score < 0 ? "−" : o.score > 0 ? "+" : ""}{fmt(Math.abs(o.score))}</p>
      </div>
      <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3">
        <p className="font-display text-lg text-center">Your bids</p>
        <div className="flex flex-wrap justify-center gap-1.5 my-2" aria-label={o.marks.map((m) => MARKS[m].label).join(", ") || "No bids"}>
          {o.marks.length === 0 && <span className="font-bold">You didn&apos;t bid</span>}
          {o.marks.map((m, i) => <span key={i} className="w-9 h-9 rounded-lg border-[3px] border-stone-900 animate-pop" style={{ background: MARKS[m].color, animationDelay: `${i * 0.12}s` }} />)}
        </div>
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-[12px] font-bold">
          {Object.values(MARKS).map((m) => <span key={m.label} className="flex items-center gap-1"><i className="w-3 h-3 rounded border-2 border-stone-900 inline-block" style={{ background: m.color }} />{m.label}</span>)}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[["🔥", "Day streak", String(save.streak)], ["🥇", "Best daily", fmt(save.best)], ["⭐", xp ? "XP earned" : "Next crate", xp ? `+${xp}` : left]].map(([i, l, v]) => (
          <div key={l} className="panel bg-gradient-to-b from-amber-800 to-amber-900 py-1.5"><div className="text-2xl leading-tight">{i}</div><div className="game-num text-lg leading-tight">{v}</div><div className="text-[12px] font-bold text-amber-100">{l}</div></div>
        ))}
      </div>
      <button className="btn-primary" onClick={onShare}>📤 Share my result</button>
      <button className="btn-go" onClick={onHome}>🏠 Home</button>
      <p className="on-scene text-center text-sm">Next crate in {left}. Everyone gets the same one.</p>
    </div>
  );
}
