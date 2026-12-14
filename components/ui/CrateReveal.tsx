"use client";
// A glow behind each item in its rarity colour, and a number that counts up.
import { useEffect, useRef, useState } from "react";
import type { Rarity } from "@/lib/rarity";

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
