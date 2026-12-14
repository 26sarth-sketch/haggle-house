"use client";
// Today's three missions. Full size in the morning and evening, one slim row at the shop counter.
import { MISSION_STARS, isDone, type Mission } from "@/lib/missions";

export default function Missions({ missions, title = "Today's missions" }: { missions: Mission[]; title?: string }) {
  if (!missions.length) return null;
  return (
    <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3 text-left">
      <div className="flex items-baseline justify-between mb-1.5">
        <p className="font-display text-lg text-white">{title}</p>
        <p className="text-sm font-semibold text-amber-200">⭐ {MISSION_STARS} each</p>
      </div>
      <ul className="flex flex-col gap-1">
        {missions.map((m) => (
          <li key={m.event} className={`flex items-center gap-2.5 text-[15px] font-semibold ${isDone(m) ? "text-emerald-300" : "text-stone-100"}`}>
            <span aria-hidden className={`w-5 h-5 shrink-0 rounded border-2 flex items-center justify-center text-sm leading-none ${isDone(m) ? "border-emerald-400 bg-emerald-600 text-white" : "border-amber-300/60"}`}>{isDone(m) ? "✓" : ""}</span>
            <span className="flex-1 leading-snug">{m.text}</span>
            {m.goal > 1 && <span className="game-num text-sm">{Math.min(m.count, m.goal)}/{m.goal}</span>}
          </li>
        ))}
      </ul>
      <p className="text-sm text-stone-300 mt-1.5">Finish all three for a free power-up.</p>
    </div>
  );
}
