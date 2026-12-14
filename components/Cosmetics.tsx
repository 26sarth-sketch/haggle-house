"use client";
// STYLES you unlock with XP and wear: the colour of your YOU marker, a badge on it, and the awning on your shop.
// They only change looks, never prices or odds.
import { createContext, useContext } from "react";
import { sfx } from "@/lib/sound";
import { ShopFront } from "./Scenes";

export interface Style { id: string; name: string; xp: number; value: string }
export type Slot = "card" | "badge" | "awning";
export type Look = Record<Slot, string>; // the chosen id in each slot
export const STYLES: Record<Slot, Style[]> = {
  card: [
    { id: "lime", name: "Felt", xp: 0, value: "radial-gradient(circle at 50% 25%,#6fa868,#1f4a2c)" },
    { id: "sunset", name: "Sunset", xp: 250, value: "linear-gradient(#e6a04a,#8c2f2a)" },
    { id: "ocean", name: "Ocean", xp: 700, value: "linear-gradient(#6fa5b5,#1c3f58)" },
    { id: "galaxy", name: "Galaxy", xp: 1500, value: "radial-gradient(circle at 25% 25%,#fff 0 2px,transparent 3px),radial-gradient(circle at 75% 40%,#fff 0 1.5px,transparent 2.5px),radial-gradient(circle at 55% 15%,#ffe14d 0 2px,transparent 3px),linear-gradient(#4f3a78,#150f2b)" },
    { id: "gold", name: "Solid gold", xp: 3000, value: "linear-gradient(135deg,#fff3a8,#ffb92e 45%,#fff3a8 55%,#e07a00)" },
  ],
  badge: [
    { id: "none", name: "None", xp: 0, value: "" },
    { id: "target", name: "Sharp eye", xp: 150, value: "🎯" },
    { id: "fire", name: "Hot streak", xp: 500, value: "🔥" },
    { id: "gem", name: "High roller", xp: 1200, value: "💎" },
    { id: "crown", name: "Yard royalty", xp: 2400, value: "👑" },
  ],
  awning: [
    { id: "red", name: "Classic", xp: 0, value: "red" },
    { id: "teal", name: "Mint", xp: 350, value: "#3d8f80" },
    { id: "purple", name: "Grape", xp: 900, value: "#6d4a9a" },
    { id: "orange", name: "Tangerine", xp: 1800, value: "#d07a2c" },
    { id: "gold", name: "Gold", xp: 2700, value: "#c9962a" },
  ],
};
const SLOT_NAME: Record<Slot, string> = { card: "Your colour", badge: "Your badge", awning: "Shop awning" };
export const DEFAULT_LOOK: Look = { card: "lime", badge: "none", awning: "red" };
export const styleOf = (look: Look, slot: Slot) => STYLES[slot].find((s) => s.id === look[slot]) ?? STYLES[slot][0];
export const unlockedBetween = (before: number, after: number) => Object.values(STYLES).flat().filter((s) => s.xp > before && s.xp <= after);

export function loadLook(): Look {
  try { return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem("hh_look") ?? "{}") }; } catch { return DEFAULT_LOOK; }
}
export function saveLook(l: Look) { try { localStorage.setItem("hh_look", JSON.stringify(l)); } catch { /* not saved */ } }

export const LookContext = createContext<Look>(DEFAULT_LOOK);
// YOU, wherever you appear: on the price rope, on the podium and at the end of the game.
export function You({ size, look, className = "", style }: { size: number; look?: Look; className?: string; style?: React.CSSProperties }) {
  const worn = useContext(LookContext), l = look ?? worn, badge = styleOf(l, "badge").value;
  return (
    <span className={`you-disc ${className}`} style={{ width: size, height: size, fontSize: size * 0.32, ...(l.card === DEFAULT_LOOK.card ? {} : { background: styleOf(l, "card").value }), ...style }}>
      YOU
      {badge && <span aria-hidden className="absolute -right-1 -top-2 leading-none" style={{ fontSize: size * 0.42, textShadow: "none" }}>{badge}</span>}
    </span>
  );
}

export function StylePicker({ xp, look, onPick }: { xp: number; look: Look; onPick: (slot: Slot, id: string) => void }) {
  const awning = styleOf(look, "awning");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="w-[96px] shrink-0 flex justify-center"><You size={84} look={look} /></div>
        <div className="flex-1 rounded-2xl border border-stone-950/80 overflow-hidden"><ShopFront awning={awning.value} /></div>
      </div>
      {(Object.keys(STYLES) as Slot[]).map((slot) => (
        <div key={slot}>
          <p className="font-display text-lg text-white mb-1">{SLOT_NAME[slot]}</p>
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={SLOT_NAME[slot]}>
            {STYLES[slot].map((s) => {
              const locked = xp < s.xp, on = look[slot] === s.id;
              return (
                <button key={s.id} type="button" role="radio" aria-checked={on} disabled={locked} onClick={() => { sfx.tap(); onPick(slot, s.id); }}
                  aria-label={locked ? `${s.name}, unlocks at ${s.xp} XP` : s.name}
                  className={`flex flex-col items-center rounded-xl border-2 p-1 transition active:scale-95 ${on ? "border-yellow-300 bg-amber-700" : "border-stone-900 bg-stone-800"}`}>
                  <span className={`w-full h-10 rounded-lg border border-stone-950/80 flex items-center justify-center text-2xl ${locked ? "brightness-[0.8] saturate-[0.8]" : ""}`} style={{ background: slot === "badge" ? "#f3e6cb" : s.value === "red" ? "#a8322b" : s.value }}>{slot === "badge" ? s.value || <span className="text-sm text-stone-500 font-black">–</span> : ""}</span>
                  <span className="text-[11px] font-black text-white leading-tight mt-1 text-center">{locked ? `🔒 ${s.xp.toLocaleString("en-IN")}` : s.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="text-center text-[13px] font-bold text-sky-100">🔒 shows the XP you need. You have {xp.toLocaleString("en-IN")} XP.</p>
    </div>
  );
}
