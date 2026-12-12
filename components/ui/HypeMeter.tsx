"use client";
// HYPE: how heated the auction is (0 to 100). The meter fills with every bid; as it rises the
// edges of the screen glow and a heartbeat starts, faster the hotter it gets.
import { useEffect } from "react";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

export default function HypeMeter({ level, beating }: { level: number; beating: boolean }) {
  const hot = level >= 50;
  const gap = Math.round((1250 - level * 6) / 50) * 50; // ms between heartbeats
  useEffect(() => {
    if (!beating || !hot) return;
    const id = setInterval(() => { sfx.heart(); buzz("heart"); }, gap);
    return () => clearInterval(id);
  }, [beating, hot, gap]);
  const color = level >= 75 ? "#ef4444" : level >= 45 ? "#f97316" : "#facc15";
  return (
    <>
      <div role="meter" aria-label="Hype" aria-valuenow={Math.round(level)} aria-valuemin={0} aria-valuemax={100} className="flex flex-col items-center gap-0.5">
        <span className={`text-xl leading-none ${hot ? "animate-heart" : "grayscale opacity-70"}`} style={{ animationDuration: `${gap}ms` }}>🔥</span>
        <div className="relative w-4 h-[72px] rounded-full border-[3px] border-stone-900 bg-stone-800 overflow-hidden">
          <div className="absolute inset-0 origin-bottom transition-transform duration-500" style={{ background: `linear-gradient(0deg, #facc15, ${color})`, transform: `scaleY(${level / 100})` }} />
        </div>
        <span className="rounded bg-stone-900 px-1 text-[11px] font-black text-amber-200">HYPE</span>
      </div>
      {/* Only opacity changes, so this stays cheap on phones */}
      <div aria-hidden className="fixed inset-0 z-[60] pointer-events-none transition-opacity duration-500" style={{ opacity: hot ? Math.min(1, (level - 35) / 65) : 0 }}>
        <div className="absolute inset-0 animate-edge" style={{ boxShadow: `inset 0 0 70px 14px ${color}`, animationDuration: `${gap}ms` }} />
      </div>
    </>
  );
}
