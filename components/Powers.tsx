"use client";
// POWER-UPS, the DAILY LUCKY WHEEL and their little UI pieces.
import { useState } from "react";
import { sfx } from "@/lib/sound";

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

// A row of power-up buttons. Only the ones that work on this screen are active.
export function PowerBar({ powers, where, onUse, disabled, used, compact }: {
  powers: Powers; where: "shop" | "auction"; onUse: (k: PowerKey) => void; disabled?: boolean; used?: Partial<Record<PowerKey, boolean>>; compact?: boolean;
}) {
  const keys = (Object.keys(POWER_INFO) as PowerKey[]).filter((k) => POWER_INFO[k].where === where);
  if (compact) {
    // Icon-only tool buttons, for between the big LEAVE and BID buttons.
    return (
      <div className="flex gap-1.5">
        {keys.map((k) => {
          const n = powers[k];
          const off = disabled || n <= 0 || used?.[k];
          return (
            <button key={k} onClick={() => !off && onUse(k)} disabled={off} title={`${POWER_INFO[k].name}: ${POWER_INFO[k].what}`} aria-label={POWER_INFO[k].name}
              className={`relative w-12 h-12 rounded-xl border border-stone-950/80 text-2xl flex items-center justify-center transition active:scale-90 ${off ? "bg-stone-700 grayscale brightness-75" : "bg-gradient-to-b from-violet-400 to-violet-700 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]"}`}>
              {POWER_INFO[k].icon}
              <span className={`absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full border border-stone-950/80 text-[11px] font-black flex items-center justify-center ${n > 0 ? "bg-yellow-300 text-stone-900" : "bg-stone-500 text-stone-300"}`}>{n}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="flex gap-2 justify-center">
      {keys.map((k) => {
        const n = powers[k];
        const off = disabled || n <= 0 || used?.[k];
        return (
          <button
            key={k}
            onClick={() => !off && onUse(k)}
            disabled={off}
            title={POWER_INFO[k].what}
            className={`relative flex items-center gap-1.5 rounded-2xl border border-stone-950/80 px-3 py-1.5 text-xs font-black transition active:scale-90 ${off ? "bg-stone-700 text-stone-400" : "bg-gradient-to-b from-violet-400 to-violet-600 text-white shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] hover:scale-105"}`}
          >
            <span className="text-lg leading-none">{POWER_INFO[k].icon}</span>
            {POWER_INFO[k].name}
            <span className={`absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full border border-stone-950/80 text-[11px] flex items-center justify-center ${n > 0 ? "bg-yellow-300 text-stone-900" : "bg-stone-500 text-stone-300"}`}>{n}</span>
          </button>
        );
      })}
    </div>
  );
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

export function LuckyWheel({ onPrize }: { onPrize: (p: Prize, label: string) => void }) {
  const [angle, setAngle] = useState(0);
  const [state, setState] = useState<"ready" | "spinning" | "done">("ready");
  const [won, setWon] = useState<string>("");
  const n = SEGMENTS.length;
  const seg = 360 / n;

  function spin() {
    if (state !== "ready") return;
    const pick = Math.floor(Math.random() * n);
    // Land the chosen segment under the pointer at the top.
    const target = 360 * 6 + (360 - (pick * seg + seg / 2));
    setState("spinning");
    setAngle(target);
    sfx.whoosh();
    const ticks = setInterval(() => sfx.tick(), 180);
    setTimeout(() => {
      clearInterval(ticks);
      setState("done");
      const s = SEGMENTS[pick];
      setWon(`${s.icon} ${s.label}`);
      sfx.win();
      onPrize(s.prize, `${s.icon} ${s.label}`);
    }, 3600);
  }

  const gradient = `conic-gradient(${SEGMENTS.map((s, i) => `${s.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(",")})`;
  return (
    <div className="panel bg-gradient-to-b from-stone-800 to-stone-900 p-3 flex flex-col items-center gap-2">
      <p className="font-display text-amber-200 text-lg">Spin for a free gift</p>
      <div className="relative w-56 h-56">
        <div className="absolute left-1/2 -top-1 -translate-x-1/2 z-10 text-3xl drop-shadow">🔻</div>
        <div
          className="w-full h-full rounded-full border border-stone-950/80 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]"
          style={{ background: gradient, transform: `rotate(${angle}deg)`, transition: state === "spinning" ? "transform 3.5s cubic-bezier(0.15, 0.85, 0.25, 1)" : "none" }}
        >
          {SEGMENTS.map((s, i) => (
            <div key={i} className="absolute inset-0 flex justify-center" style={{ transform: `rotate(${i * seg + seg / 2}deg)` }}>
              <div className="mt-3 flex flex-col items-center text-white font-black text-[11px] drop-shadow">
                <span className="text-xl leading-none">{s.icon}</span>{s.label}
              </div>
            </div>
          ))}
        </div>
        <button
          onClick={spin}
          disabled={state !== "ready"}
          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-yellow-300 border border-stone-950/80 font-display text-stone-900 text-sm shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] active:scale-90 disabled:opacity-90"
        >
          {state === "ready" ? "SPIN!" : state === "spinning" ? "…" : "🎉"}
        </button>
      </div>
      <p className="text-sm font-bold text-amber-100 h-5">{state === "done" ? `You won ${won}!` : state === "ready" ? "One free spin every morning" : "Round and round…"}</p>
    </div>
  );
}
