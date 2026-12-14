"use client";
// YOUR PADDLE. Tap it to bid the next price, or push it up with your thumb to bid higher: the
// further you push, the bigger the jump. Pull it back down to change your mind. The ring is the clock.
import { useRef, useState } from "react";
import { useFinger } from "./Screen";
import { Hand } from "./Fx";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const MAX_STEPS = 12, NOTCH = 15; // canvas units per extra step

export default function BidPaddle({ high, step, cash, state, left, total, scale, hint, onBid }: {
  high: number; step: number; cash: number; state: "go" | "wait" | "winning" | "poor"; left: number; total: number; scale: number; hint: boolean; onBid: (amount: number) => void;
}) {
  const [pull, setPull] = useState(0);
  const [held, setHeld] = useState(false);
  const last = useRef(0);
  const on = state === "go";
  const limit = Math.max(0, Math.min(MAX_STEPS, Math.floor((cash - high) / step) - 1));
  const levelAt = (up: number) => Math.max(0, Math.min(limit, Math.floor((up - 12) / NOTCH)));
  const level = on && held ? levelAt(pull) : 0;
  const amount = high + step * (1 + level);

  const finger = useFinger(scale, {
    start: () => { if (!on) return; last.current = 0; setHeld(true); setPull(0); },
    move: (_, dy) => {
      if (!on) return;
      const up = Math.min(215, -dy);
      setPull(up);
      const l = levelAt(up);
      if (l !== last.current) { last.current = l; sfx.charge(l); buzz("charge"); }
    },
    end: (_, dy) => {
      const go = on && held && -dy > -30;
      const pay = high + step * (1 + levelAt(-dy));
      setHeld(false); setPull(0);
      if (go) onBid(pay);
    },
    cancel: () => { setHeld(false); setPull(0); },
  });

  const R = 58, C = 2 * Math.PI * R, pct = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const ring = left < 2.2 ? "#ff5a45" : left < total / 2 ? "#ffc04d" : "#b6f08a";
  return (
    <div className="relative" style={{ width: 128, height: 128 }}>
      {held && level > 0 && Array.from({ length: level }, (_, i) => <i key={i} aria-hidden className="absolute left-1/2 -translate-x-1/2 h-1 rounded-full bg-yellow-300" style={{ bottom: 70 + i * NOTCH, width: 16 + i * 4, opacity: 0.35 + i * 0.05 }} />)}
      <button type="button" {...finger} onClick={(e) => { if (e.detail === 0 && on) onBid(high + step); }} onContextMenu={(e) => e.preventDefault()} aria-disabled={!on}
        aria-label={on ? `Bid ${fmt(high + step)}. Push up for more.` : state === "winning" ? "Bid: you're winning" : state === "poor" ? "Bid: not enough cash" : "Bid: wait"}
        className={`paddle paddle-${state} ${on && !held ? (left < 2.2 ? "animate-throb" : "paddle-ready") : ""} ${level >= 8 ? "animate-shake-loop" : ""}`}
        style={{ transform: `translateY(${-Math.max(-24, pull)}px) rotate(${held ? -4 : 0}deg)`, transition: held ? "none" : "transform 0.25s cubic-bezier(0.3,1.6,0.5,1)" }}>
        <i aria-hidden className="paddle-stick" />
        <span className="paddle-face" style={level ? { background: `radial-gradient(circle at 40% 28%, #fff0b8, hsl(${44 - level * 3.2} 92% 52%) 45%, hsl(${30 - level * 2.4} 80% 34%))`, color: "#2a1206", textShadow: "none" } : undefined}>
          {on ? <><b className="font-display font-normal leading-none" style={{ fontSize: amount >= 10000 ? 27 : 33 }}>{fmt(amount)}</b><small className="font-display text-[17px] leading-none">{level ? `+${fmt(amount - high)}` : "BID"}</small></>
            : <span className="text-[44px] leading-none">{state === "winning" ? "👑" : state === "poor" ? "💸" : <span className="dots"><i /><i /><i /></span>}</span>}
        </span>
        {on && <svg aria-hidden viewBox="0 0 128 128" className="absolute inset-0 -rotate-90 overflow-visible"><circle cx="64" cy="64" r={R} fill="none" stroke="rgba(15,9,6,0.65)" strokeWidth="9" /><circle cx="64" cy="64" r={R} fill="none" stroke={ring} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: "stroke-dashoffset 120ms linear" }} /></svg>}
      </button>
      {hint && on && !held && <Hand move="up" style={{ left: 74, top: 40 }} />}
    </div>
  );
}
