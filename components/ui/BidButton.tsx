"use client";
// BID: tap for the normal raise, or press and hold to charge up a big one. Let go to bid,
// or slide your finger off the button to cancel.
import { useCallback, useEffect, useRef, useState } from "react";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const MAX_STEPS = 12;

export default function BidButton({ high, step, cash, disabled, hint, onBid }: {
  high: number; step: number; cash: number; disabled: boolean; hint: string | null; onBid: (amount: number) => void;
}) {
  const [charge, setCharge] = useState(0); // extra steps on top of the normal raise
  const level = useRef(0);
  const held = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const limit = Math.max(0, Math.min(MAX_STEPS, Math.floor((cash - high) / step) - 1));

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null; held.current = false; level.current = 0;
    setCharge(0);
  }, []);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function down(e: React.PointerEvent) {
    if (disabled || e.button !== 0) return;
    (e.target as Element).releasePointerCapture?.(e.pointerId); // so sliding off the button counts as leaving it
    stop();
    held.current = true;
    let ticks = 0;
    timer.current = setInterval(() => {
      ticks += 1;
      if (ticks < 3 || level.current >= limit) return; // a quick tap never charges
      level.current += 1;
      setCharge(level.current);
      sfx.charge(level.current); buzz("charge");
    }, 140);
  }
  function up() {
    if (!held.current) return;
    const amount = high + step * (1 + level.current);
    stop();
    if (!disabled) onBid(amount);
  }

  const shown = disabled ? 0 : charge;
  return (
    <button type="button" disabled={disabled}
      onPointerDown={down} onPointerUp={up} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0 && !disabled) onBid(high + step); }} // keyboard and screen readers
      aria-label={disabled ? "Bid" : `Bid ${fmt(high + step)}. Hold for a bigger bid.`}
      className={`game-btn h-[68px] rounded-xl border border-stone-950/80 bg-gradient-to-b from-[#69b56a] via-[#3a8350] to-[#256138] text-white shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-1 active:shadow-none transition disabled:saturate-[0.5] disabled:brightness-[0.55]  select-none touch-none ${shown >= 8 ? "animate-shake-loop" : ""}`}>
      <i aria-hidden className="!absolute inset-0 origin-left bg-gradient-to-r from-amber-300 to-rose-500 transition-transform duration-100" style={{ transform: `scaleX(${limit ? shown / limit : 0})` }} />
      <span className="font-display text-3xl leading-none text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">{shown ? fmt(high + step * (1 + shown)) : "BID"}</span>
      <span className="text-[12px] font-black">{shown ? "let go to bid!" : hint ?? `💰 ${fmt(high + step)} · hold for more`}</span>
    </button>
  );
}

// One-tap raises. Small at first, bigger once the price climbs.
export function QuickBids({ high, cash, disabled, onBid }: { high: number; cash: number; disabled: boolean; onBid: (amount: number) => void }) {
  const raises = high < 500 ? [10, 25, 50] : high < 1500 ? [50, 100, 250] : [100, 250, 500];
  return (
    <div className="flex flex-1 gap-1.5" role="group" aria-label="Quick bids">
      {raises.map((r) => (
        <button key={r} type="button" disabled={disabled || cash < high + r} onClick={() => onBid(high + r)}
          className="flex-1 h-12 rounded-full border border-stone-950/80 bg-gradient-to-b from-amber-200 to-amber-400 font-display text-lg text-stone-900 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-0.5 active:shadow-none disabled:saturate-[0.5] disabled:brightness-[0.55] ">
          +{r}
        </button>
      ))}
    </div>
  );
}
