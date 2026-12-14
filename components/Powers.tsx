"use client";
// POWER-UPS, the DAILY LUCKY WHEEL and their little UI pieces.
import { useEffect, useRef, useState } from "react";
import { Hand } from "./ui/Fx";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

export type PowerKey = "xray" | "charm" | "flash" | "freeze" | "read";
export type Powers = Record<PowerKey, number>;

export const POWER_INFO: Record<PowerKey, { icon: string; name: string; what: string; where: "shop" | "auction" }> = {
  xray: { icon: "🔬", name: "X-Ray", what: "Shows for certain if a seller's item is fake", where: "shop" },
  charm: { icon: "💬", name: "Charm", what: "Customer softens 10% and stays one round longer", where: "shop" },
  flash: { icon: "🔦", name: "Flashlight", what: "Shine a light into one sealed mystery box", where: "auction" },
  freeze: { icon: "🧊", name: "Freeze", what: "Adds 5 seconds to the auction clock", where: "auction" },
  read: { icon: "👀", name: "Read room", what: "See who's nearly out of money, and who's bluffing", where: "auction" },
};

export const START_POWERS: Powers = { xray: 1, charm: 1, flash: 2, freeze: 1, read: 1 };

export function randomPower(): PowerKey {
  const keys: PowerKey[] = ["xray", "charm", "flash", "freeze", "read"];
  return keys[Math.floor(Math.random() * keys.length)];
}

// The daily lucky wheel: one free spin each morning.
export type Prize = { kind: "power"; power: PowerKey } | { kind: "cash"; amount: number } | { kind: "bonus"; amount: number };
const SEGMENTS: { label: string; icon: string; color: string; prize: Prize }[] = [
  { label: "X-Ray", icon: "🔬", color: "#5b3f2a", prize: { kind: "power", power: "xray" } },
  { label: "+300", icon: "💰", color: "#b9822f", prize: { kind: "cash", amount: 300 } },
  { label: "Charm", icon: "💬", color: "#7a2a22", prize: { kind: "power", power: "charm" } },
  { label: "+150 ⭐", icon: "⭐", color: "#2f6f42", prize: { kind: "bonus", amount: 150 } },
  { label: "Freeze", icon: "🧊", color: "#5b3f2a", prize: { kind: "power", power: "freeze" } },
  { label: "+600", icon: "💎", color: "#b9822f", prize: { kind: "cash", amount: 600 } },
  { label: "Flashlight", icon: "🔦", color: "#7a2a22", prize: { kind: "power", power: "flash" } },
  { label: "+100", icon: "🪙", color: "#2f6f42", prize: { kind: "cash", amount: 100 } },
];

// Grab the wheel and flick it. However you flick, the prize is picked fairly at random.
export function LuckyWheel({ size, onPrize }: { size: number; onPrize: (p: Prize, icon: string, label: string) => void }) {
  const [angle, setAngle] = useState(0);
  const [state, setState] = useState<"ready" | "held" | "spinning" | "done">("ready");
  const box = useRef<HTMLButtonElement>(null);
  const grab = useRef({ last: 0, at: 0, turned: 0 });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout); }, []);
  const seg = 360 / SEGMENTS.length;

  const pointer = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };
  function spin(way: 1 | -1) {
    if (state === "spinning" || state === "done") return;
    const pick = Math.floor(Math.random() * SEGMENTS.length);
    // Stop with the chosen slice under the pointer at the top, after at least five turns.
    const rest = 360 - (pick * seg + seg / 2), turns = ((rest - angle) % 360 + 360) % 360;
    setState("spinning");
    setAngle(way > 0 ? angle + 1800 + turns : angle - 2160 + turns);
    sfx.whoosh(); buzz("bid");
    for (let i = 1; i <= 24; i++) timers.current.push(setTimeout(() => { sfx.tick(); if (i > 16) buzz("charge"); }, 2500 * Math.pow(i / 24, 2.3)));
    timers.current.push(setTimeout(() => { setState("done"); sfx.win(); buzz("sold"); const s = SEGMENTS[pick]; onPrize(s.prize, s.icon, s.label.replace(/ ⭐$/, "")); }, 2650));
  }

  const gradient = `conic-gradient(${SEGMENTS.map((s, i) => `${s.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(",")})`;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <button ref={box} type="button" disabled={state === "spinning" || state === "done"} aria-label="Spin the lucky wheel" className="absolute inset-0 rounded-full touch-none cursor-grab"
        onPointerDown={(e) => { if (state !== "ready") return; e.currentTarget.setPointerCapture?.(e.pointerId); grab.current = { last: pointer(e), at: angle, turned: 0 }; setState("held"); }}
        onPointerMove={(e) => { if (state !== "held") return; const g = grab.current, a = pointer(e); let d = a - g.last; if (d > 180) d -= 360; if (d < -180) d += 360; g.last = a; if (Math.floor(g.turned / seg) !== Math.floor((g.turned + d) / seg)) sfx.tick(); g.turned += d; setAngle(g.at + g.turned); }}
        onPointerUp={() => { if (state === "held") spin(grab.current.turned < -3 ? -1 : 1); }} onPointerCancel={() => setState("ready")} onClick={(e) => { if (e.detail === 0) spin(1); }}>
        <span className="wheel" style={{ background: gradient, transform: `rotate(${angle}deg)`, transition: state === "spinning" ? "transform 2.6s cubic-bezier(0.12, 0.75, 0.2, 1)" : "none" }}>
          {SEGMENTS.map((s, i) => (
            <span key={i} className="absolute inset-0 flex justify-center" style={{ transform: `rotate(${i * seg + seg / 2}deg)` }}>
              <span className="flex flex-col items-center text-white font-display" style={{ marginTop: size * 0.06, fontSize: size * 0.055 }}><span className="leading-none" style={{ fontSize: size * 0.14 }}>{s.icon}</span>{s.prize.kind !== "power" && s.label.replace(/ ⭐$/, "")}</span>
            </span>
          ))}
        </span>
        <span aria-hidden className="wheel-hub">🎁</span>
      </button>
      <span aria-hidden className={`absolute left-1/2 -top-5 -translate-x-1/2 text-[46px] leading-none drop-shadow-[0_4px_5px_rgba(0,0,0,0.6)] pointer-events-none ${state === "spinning" ? "animate-shake-loop" : ""}`}>🔻</span>
      {state === "ready" && <Hand move="side" className="!text-[64px]" style={{ left: "44%", top: "66%" }} />}
    </div>
  );
}
