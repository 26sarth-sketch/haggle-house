"use client";
// How today's daily crate went: your profit, the story of your bids as coloured squares, and your streak.
import { useEffect, useState } from "react";
import { MARKS, dailyText, untilNextDaily, type DailySave } from "@/lib/progress";
import { motion, MotionConfig } from "motion/react";
import Screen from "./ui/Screen";
import { Burst, Round } from "./ui/Fx";
import { CountUp } from "./ui/CrateReveal";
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
  const o = save.last!, up = o.score >= 0;
  const [left, setLeft] = useState(untilNextDaily);
  useEffect(() => { const t = setInterval(() => setLeft(untilNextDaily()), 20_000); return () => clearInterval(t); }, []);
  return (
    <MotionConfig reducedMotion="user">
      <Screen label={`Daily crate ${o.num}`} className="!bg-transparent">
        {(c) => {
          const main = (
            <>
              <motion.div className="relative" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 170, damping: 12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/scenes/chest.png" alt="" className="w-[210px] h-[164px] object-contain" />
                {(o.won ? up : o.dodged) && <Burst icon={o.won ? "💵" : "✨"} n={22} spread={220} drop={400} size={34} />}
              </motion.div>
              <h2 className="game-title text-[46px] text-center">{o.won ? (up ? "Crate won!" : "You overpaid!") : o.dodged ? "Smart to walk!" : "You let it go!"}</h2>
              <p className={`big-num !text-[84px] ${o.score > 0 ? "text-lime-300" : o.score < 0 ? "text-rose-300" : "text-amber-100"}`}><CountUp value={o.score} sign={o.score !== 0} ms={1100} /></p>
            </>
          );
          const rest = (
            <>
              <div className="flex flex-wrap justify-center gap-2" role="img" aria-label={`Your bids: ${o.marks.map((m) => MARKS[m].label).join(", ") || "none"}`}>
                {o.marks.map((m, i) => <span key={i} title={MARKS[m].label} className="w-11 h-11 rounded-xl border-[3px] border-stone-950 animate-pop shadow-lg" style={{ background: MARKS[m].color, animationDelay: `${0.5 + i * 0.12}s`, animationFillMode: "backwards" }} />)}
              </div>
              <div className="flex gap-8">
                {[["🔥", String(save.streak), "day streak"], ["🥇", fmt(save.best), "best"], xp ? ["⭐", `+${xp}`, "XP"] : ["⏰", left, "next crate"]].map(([i, v, l]) => <span key={l} className="flex flex-col items-center"><span className="text-[44px] leading-none">{i}</span><span className="big-num !text-[30px] mt-1">{v}</span><span className="badge-word !text-[15px]">{l}</span></span>)}
              </div>
              <div className="flex items-center gap-6">
                <Round icon="🏠" label="Home" tone="cream" size={78} onClick={onHome} />
                <Round icon="📸" label="Share my result" tone="gold" size={108} className="animate-bob" onClick={onShare} />
              </div>
            </>
          );
          return (
            <>
              <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.5), rgba(15,9,6,0.35) 40%, rgba(15,9,6,0.85))" }} />
              {c.tall ? <div className="absolute inset-0 flex flex-col items-center justify-evenly" style={{ paddingTop: 20 + c.top, paddingBottom: 16 + c.bottom }}><div className="flex flex-col items-center">{main}</div>{rest}</div>
                : <div className="absolute inset-0 grid grid-cols-2 items-center"><div className="flex flex-col items-center">{main}</div><div className="flex flex-col items-center gap-8">{rest}</div></div>}
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}
