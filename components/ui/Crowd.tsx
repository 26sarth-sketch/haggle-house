"use client";
// THE CROWD: your rivals stand in front of the container. They lean in to think, jump and throw their
// paddle up to bid, and when the price is too much they walk off, so you can see who is left at a glance.
import { motion, type TargetAndTransition } from "motion/react";
import Face, { type Mood } from "../Face";

export type Act = "idle" | "think" | "bid" | "fold";
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

const MOVES: Record<Act, TargetAndTransition> = {
  idle: { y: [0, -3, 0], rotate: 0, scale: 1, transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" } },
  think: { y: [0, 3, 0], rotate: [-5, 5, -5], scale: 1.04, transition: { duration: 0.7, repeat: Infinity, ease: "easeInOut" } },
  bid: { y: [0, -44, 0, -10, 0], rotate: [0, -8, 5, 0, 0], scale: [0.94, 1.16, 1.06, 1.1, 1.1], transition: { duration: 0.55 } },
  fold: { y: [0, -8, 74], rotate: [0, 6, 14], scale: [1, 1, 0.9], transition: { duration: 0.55, times: [0, 0.25, 1] } },
};

export default function Crowd({ people, x, bottom, size }: {
  people: { key: string; look: string; name: string; mood: Mood; act: Act; leading: boolean; out: boolean; price: number; emote?: { id: number; icon: string }; say?: { id: number; text: string }; read?: string }[];
  x: number[]; bottom: number; size: number;
}) {
  return (
    <>
      {people.map((p, i) => (
        <motion.div key={p.key} className="absolute" style={{ left: x[i] - size / 2, bottom, width: size, zIndex: 60 + (p.say ? 9 : p.leading ? 5 : i) }}
          initial={{ x: i < 2 ? -260 : 260, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 170, damping: 19, delay: i * 0.09 }}>
          {/* Their paddle, up in the air with the price on it while they lead */}
          <motion.div className="absolute z-0" style={{ right: -30, bottom: size * 0.5, transformOrigin: "50% 100%" }}
            animate={p.leading && !p.out ? { y: -size * 0.42, rotate: 10, scale: 1, opacity: 1 } : { y: 34, rotate: -24, scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 480, damping: 17 }}>
            <span className="rival-paddle">{p.price ? fmt(p.price) : ""}</span>
          </motion.div>
          <motion.div animate={MOVES[p.out ? "fold" : p.act]} className="relative origin-bottom" style={{ filter: p.out ? "grayscale(1) brightness(0.6)" : p.leading ? "drop-shadow(0 0 12px rgba(255,208,104,0.95))" : "drop-shadow(0 5px 8px rgba(0,0,0,0.6))" }}>
            <Face k={p.look} mood={p.mood} size={size} badged={false} />
          </motion.div>
          <span className={`name-tag ${p.out ? "opacity-0" : ""} ${p.leading ? "!bg-yellow-300" : ""}`}>{p.name}</span>
          {p.act === "think" && !p.out && <span role="status" aria-label={`${p.name} is thinking`} className="thought" style={{ bottom: size + 2 }}><span className="dots"><i /><i /><i /></span></span>}
          {p.emote && <span key={`e${p.emote.id}`} aria-hidden className="absolute left-0 z-20 text-[34px] animate-emote pointer-events-none" style={{ bottom: size * 0.8 }}>{p.emote.icon}</span>}
          {p.read && <span className="thought !text-[19px] !px-2" style={{ bottom: size + 2 }}>{p.read}</span>}
          {p.say && (
            <motion.span key={p.say.id} role="status" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 20 }}
              className="bubble absolute w-max max-w-[156px] text-[15px]" style={{ bottom: -6, ...(i === 0 ? { left: Math.max(size / 2 - x[0] + 12, -24) } : i === 1 ? { left: "50%", translate: "-50% 0" } : { right: -10 }) }}>{p.say.text}</motion.span>
          )}
        </motion.div>
      ))}
    </>
  );
}
