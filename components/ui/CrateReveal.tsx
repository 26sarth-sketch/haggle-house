"use client";
// Opening a container: a glow behind each item in its rarity colour, a number that counts up,
// and the "you missed out" screen when a rival takes it.
import { useEffect, useRef, useState } from "react";
import { ItemArt } from "../Art";
import { RARITY_LABEL, rarityFor, type Rarity } from "@/lib/rarity";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
export const GLOW: Record<Rarity, string> = { common: "#d6c3a5", rare: "#7fb3c8", epic: "#b48ad0", legendary: "#f0b94a" };

// Spinning light rays behind a freshly opened item. Rarer = bigger.
export function RarityGlow({ rarity }: { rarity: Rarity }) {
  const size = { common: 90, rare: 130, epic: 170, legendary: 230 }[rarity];
  const c = GLOW[rarity];
  return (
    <span aria-hidden className="absolute left-1/2 top-1/2 -z-10 pointer-events-none" style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }}>
      <span className="absolute inset-0 rounded-full animate-glow-in" style={{ background: `radial-gradient(circle, ${c} 0%, ${c}88 30%, transparent 68%)` }} />
      {rarity !== "common" && (
        <span className="absolute inset-0 animate-rays" style={{ background: `repeating-conic-gradient(${c}aa 0 12deg, transparent 12deg 30deg)`, maskImage: "radial-gradient(circle, #000 20%, transparent 68%)", WebkitMaskImage: "radial-gradient(circle, #000 20%, transparent 68%)" }} />
      )}
    </span>
  );
}

export function CountUp({ value, sign, ms = 600 }: { value: number; sign?: boolean; ms?: number }) {
  const [n, setN] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current, t0 = performance.now();
    let id = 0;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      const v = a + (value - a) * (1 - Math.pow(1 - k, 3));
      from.current = v; setN(v);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value, ms]);
  const r = Math.round(n);
  return <>{sign ? (r >= 0 ? "+" : "−") : ""}{fmt(sign ? Math.abs(r) : r)}</>;
}

// A rival won it: show exactly what got away (or the bullet you dodged).
export function MissedOut({ winner, price, total, items }: {
  winner: string; price: number; total: number; items: { name: string; emoji: string; trueValue: number; junk: boolean }[];
}) {
  const profit = total - price;
  const missed = profit > 0;
  const sorted = [...items].sort((a, b) => b.trueValue - a.trueValue);
  const best = sorted[0];
  const r = rarityFor(best.trueValue);
  return (
    <div className="text-center">
      <div className="relative isolate mx-auto w-28 h-28 my-3 flex items-center justify-center">
        <RarityGlow rarity={r} />
        <ItemArt emoji={best.emoji} className="w-24 h-24 text-7xl animate-pop" />
      </div>
      <span className={`relative font-display text-xs px-2 py-0.5 rounded border border-stone-950/80 ${RARITY_LABEL[r].color}`}>{RARITY_LABEL[r].text}</span>
      <p className="font-display text-xl text-white mt-1">{best.name} · 💰{fmt(best.trueValue)}</p>
      <div className="flex flex-wrap justify-center gap-1.5 mt-2">
        {sorted.slice(1).map((it, i) => (
          <div key={i} className={`w-14 rounded-xl border-2 p-1 ${it.junk ? "opacity-60" : ""}`} style={{ borderColor: it.junk ? "#57534e" : GLOW[rarityFor(it.trueValue)], background: "#1a100a" }}>
            <ItemArt emoji={it.emoji} className="w-8 h-8 mx-auto text-2xl" />
            <span className="block text-[11px] font-black text-white">{it.junk ? "junk" : fmt(it.trueValue)}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm font-bold text-sky-100">{winner} paid 💰{fmt(price)} · it was worth 💰{fmt(total)}</p>
      <p className={`font-display text-2xl ${missed ? "text-rose-300" : "text-lime-300"}`}>{winner} {missed ? "made" : profit === 0 ? "broke even" : "lost"} {profit !== 0 && <>💰{fmt(Math.abs(profit))}</>}</p>
    </div>
  );
}
