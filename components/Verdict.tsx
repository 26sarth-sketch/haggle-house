"use client";
// THE VERDICT: the thing you bought (or sent away) fills the screen, and the stamp comes down.
import { useEffect, useRef } from "react";
import { ItemArt } from "./Art";
import Screen from "./ui/Screen";
import { Burst } from "./ui/Fx";
import { sfx } from "@/lib/sound";

export interface Reveal { emoji: string; name: string; fake: boolean; value: number; kind: "bought" | "passed"; stars?: number }
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function Verdict({ reveal, onClose }: { reveal: Reveal; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => { const s = setTimeout(() => sfx.stamp(), 560), t = setTimeout(() => closeRef.current(), 2200); return () => { clearTimeout(s); clearTimeout(t); }; }, []);
  const good = reveal.kind === "bought" ? !reveal.fake : reveal.fake; // sending a fake away is a good call
  const headline = reveal.kind === "bought" ? (reveal.fake ? "Conned!" : "Nice buy!") : (reveal.fake ? "Good call!" : "It was real…");
  const rays = "radial-gradient(circle,#000 12%,transparent 66%)";
  return (
    <Screen label="The verdict" className="!z-[65] !bg-stone-950/80 animate-fade">
      {(c) => (
        <button type="button" className={`absolute inset-0 flex flex-col items-center justify-center ${reveal.kind === "bought" && reveal.fake ? "animate-shake" : ""}`} onClick={onClose} aria-label="Carry on">
          <span aria-hidden className="absolute animate-rays" style={{ left: c.W / 2 - 400, top: c.H / 2 - 430, width: 800, height: 800, background: `repeating-conic-gradient(${good ? "rgba(255,206,84,0.45)" : "rgba(200,60,40,0.4)"} 0 11deg, transparent 11deg 26deg)`, maskImage: rays, WebkitMaskImage: rays }} />
          <span className="relative spin-in"><ItemArt emoji={reveal.emoji} style={{ width: c.tall ? 250 : 200, height: c.tall ? 250 : 200, fontSize: 170 }} className={reveal.fake ? "saturate-50" : ""} />
            <span className={`verdict ${reveal.fake ? "text-rose-500 border-rose-500" : "text-emerald-400 border-emerald-400"}`}>{reveal.fake ? "FAKE" : "REAL"}</span>
          </span>
          {good && <span className="relative"><Burst icon={reveal.fake ? "⭐" : "🪙"} n={18} spread={190} drop={330} size={32} /></span>}
          <span className={`big-num relative mt-8 !text-[54px] ${good ? "text-lime-300" : "text-rose-300"}`}>{headline}</span>
          <span className="relative mt-3 font-display text-[30px] text-amber-100">{reveal.kind === "passed" && reveal.fake ? `+${reveal.stars ?? 0} ⭐` : reveal.kind === "bought" && reveal.fake ? "💔" : `💰 ${fmt(reveal.value)}`}</span>
        </button>
      )}
    </Screen>
  );
}
