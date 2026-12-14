"use client";
// Today's three missions as three badges. The ring fills up as you go; tap one to read the whole thing.
import { useState } from "react";
import { MISSION_STARS, isDone, type Mission } from "@/lib/missions";
import { sfx } from "@/lib/sound";

export default function Missions({ missions, size = 78 }: { missions: Mission[]; size?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!missions.length) return null;
  const m = open === null ? null : missions[open];
  return (
    <div className="flex flex-col items-center">
      <div className="flex justify-center gap-2">
        {missions.map((x, i) => {
          const done = isDone(x), part = Math.min(1, x.count / x.goal) * 360;
          return (
            <button key={x.event} type="button" onClick={() => { sfx.tap(); setOpen(open === i ? null : i); }} aria-label={`${x.text}. ${done ? "Done" : `${x.count} of ${x.goal}`}. ${MISSION_STARS} stars`}
              className="badge animate-pop" style={{ width: size + 28, animationDelay: `${i * 0.09}s`, animationFillMode: "backwards" }}>
              <span className="badge-ring" style={{ width: size, height: size, background: `conic-gradient(#8fd06a ${done ? 360 : part}deg, rgba(240,194,100,0.35) 0)` }}>
                <span className={`badge-disc ${done ? "badge-done" : ""}`} style={{ fontSize: size * 0.46 }}>{x.icon}</span>
                {done ? <span className="badge-tick" aria-hidden>✅</span> : x.goal > 1 && <b>{x.count}/{x.goal}</b>}
              </span>
              <span className="badge-word">{x.short}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className={`scrap mt-2 !text-[15px] text-center transition-opacity ${m ? "" : "opacity-0"}`}>{m ? `${m.text} +${MISSION_STARS} ⭐` : "Tap a badge"}</p>
    </div>
  );
}
