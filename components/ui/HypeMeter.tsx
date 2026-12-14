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
  const color = level >= 75 ? "#d9483a" : level >= 45 ? "#d9772e" : "#e0a43c";
  return (
    <>
      <div role="meter" aria-label="Hype" aria-valuenow={Math.round(level)} aria-valuemin={0} aria-valuemax={100} className="flex items-center gap-1 rounded-full bg-stone-950/80 pl-1.5 pr-2.5 py-1">
        <span className={`text-lg leading-none ${hot ? "animate-heart" : "grayscale opacity-70"}`} style={{ animationDuration: `${gap}ms` }}>🔥</span>
        <div className="relative w-12 h-2.5 rounded-full bg-stone-700 overflow-hidden">
          <div className="absolute inset-0 origin-left transition-transform duration-500" style={{ background: `linear-gradient(90deg, #e0a43c, ${color})`, transform: `scaleX(${level / 100})` }} />
        </div>
      </div>
      {/* Only opacity changes, so this stays cheap on phones */}
      <div aria-hidden className="fixed inset-0 z-[60] pointer-events-none transition-opacity duration-500" style={{ opacity: hot ? Math.min(1, (level - 35) / 65) : 0 }}>
        <div className="absolute inset-0 animate-edge" style={{ boxShadow: `inset 0 0 70px 14px ${color}`, animationDuration: `${gap}ms` }} />
      </div>
    </>
  );
}
