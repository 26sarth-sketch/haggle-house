"use client";
// A bidder's card. They breathe while waiting, lean in to think, jump when they bid and slump when they fold.
import { motion } from "motion/react";
import Face, { type Mood } from "../Face";

export type Act = "idle" | "think" | "bid" | "fold";
const BACK: Record<string, string> = {
  rose: "linear-gradient(#ffb3cf,#f0588f)", vinnie: "linear-gradient(#b79bff,#6a3fd6)", hank: "linear-gradient(#ffd07a,#e98a24)",
  tiffany: "linear-gradient(#8fe9ff,#1fa5dc)", cordelia: "linear-gradient(#b8f08a,#4fae3a)",
};
const MOVES = {
  idle: { y: [0, -1.5, 0], scaleY: [1, 1.025, 1], rotate: 0, transition: { duration: 2.6, repeat: Infinity, ease: "easeInOut" as const } },
  think: { y: 0, scaleY: 1, rotate: [-4, 4, -4], transition: { duration: 1.1, repeat: Infinity, ease: "easeInOut" as const } },
  bid: { y: [0, -13, 0, -4, 0], scaleY: [0.9, 1.08, 0.94, 1.02, 1], rotate: [0, -5, 4, 0, 0], transition: { duration: 0.6 } },
  fold: { y: 6, scaleY: 0.93, rotate: 7, transition: { type: "spring" as const, stiffness: 160, damping: 12 } },
};

export default function PortraitCard({ who, name, mood, act, leading, folded, caption, back, badge }: {
  who: string; name: string; mood: Mood; act: Act; leading: boolean; folded: boolean; caption?: string; back?: string; badge?: string; // the player's unlocked style
}) {
  const you = who === "player";
  return (
    <motion.div animate={{ scale: leading ? 1.07 : 1 }} transition={{ type: "spring", stiffness: 400, damping: 16 }}
      className={`relative rounded-2xl border-[3px] overflow-hidden shadow-[0_3px_0_#1d1238] ${leading ? "border-yellow-300 ring-[3px] ring-stone-900" : "border-stone-900"} ${folded ? "grayscale opacity-60" : ""}`}
      style={{ background: you ? back ?? "linear-gradient(#c6f56b,#3fae3a)" : BACK[who] ?? "linear-gradient(#8fd0ff,#2f7de0)" }}>
      {badge && <span aria-hidden className="absolute left-0.5 top-0 z-10 text-lg leading-none">{badge}</span>}
      <motion.div variants={MOVES} animate={act} className="h-[50px] flex items-end justify-center origin-bottom">
        {you ? <span className="font-display text-[28px] text-yellow-300 -rotate-6 self-center drop-shadow-[0_3px_0_#1d1238]" style={{ WebkitTextStroke: "1.5px #1d1238", paintOrder: "stroke" }}>YOU</span> : <Face k={who} mood={mood} size={50} />}
      </motion.div>
      <div className={`text-center text-[12px] leading-[18px] font-black truncate px-0.5 ${leading ? "bg-yellow-300 text-stone-900" : "bg-stone-900 text-white"}`}>{caption ?? name}</div>
    </motion.div>
  );
}
