"use client";
// Small bits of motion used everywhere: things bursting out, the pointing hand, round buttons, your wallet.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CountUp } from "./CrateReveal";
import { sfx } from "@/lib/sound";

// Notes, coins or dust flying out of a point, then falling. Purely for show.
export function Burst({ n = 14, icon = "💵", spread = 150, drop = 260, size = 24 }: { n?: number; icon?: string; spread?: number; drop?: number; size?: number }) {
  return (
    <span aria-hidden className="absolute left-1/2 top-1/2 pointer-events-none">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4, r = spread * (0.55 + ((i * 37) % 45) / 100);
        return <span key={i} className="burst" style={{ fontSize: size, "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r * 0.75 - spread * 0.45}px`, "--fall": `${drop}px`, "--rot": `${(i % 2 ? 1 : -1) * (160 + i * 25)}deg`, animationDelay: `${(i % 4) * 22}ms` } as CSSProperties}>{icon === "dust" ? <i className="puff" /> : icon}</span>;
      })}
    </span>
  );
}

// Broken planks, when a box bursts open.
export function Splinters({ n = 9 }: { n?: number }) {
  return (
    <span aria-hidden className="absolute left-1/2 top-1/2 pointer-events-none">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + 0.3, r = 70 + ((i * 29) % 50);
        return <span key={i} className="burst" style={{ width: 9 + (i % 3) * 5, height: 26 + (i % 4) * 9, borderRadius: 2, background: i % 2 ? "linear-gradient(90deg,#a06a3a,#6b4122)" : "linear-gradient(90deg,#c08a4e,#7c4f2a)", "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r - 40}px`, "--fall": "190px", "--rot": `${(i % 2 ? 1 : -1) * (120 + i * 40)}deg` } as CSSProperties} />;
      })}
    </span>
  );
}

// A hand that shows the gesture instead of a sentence that explains it.
export function Hand({ move = "tap", className = "", style }: { move?: "tap" | "up" | "right" | "side"; className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={`hand hand-${move} ${className}`} style={style}>👆</span>;
}

// The only kind of button in a scene: big, round, one picture.
// "💬 Feedback": a labelled pill, so nobody has to guess what the speech-bubble icon means.
// `compact` stacks the word under the icon, for the shop's narrow side column.
export function FeedbackPill({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  return <button type="button" className={`feedback-pill ${compact ? "compact" : ""}`} onClick={() => { sfx.tap(); onClick(); }}><span aria-hidden>💬</span>Feedback</button>;
}

export function Round({ icon, label, onClick, disabled, tone = "cream", size = 60, count, children, className = "", style }: {
  icon?: ReactNode; label: string; onClick: () => void; disabled?: boolean; tone?: "cream" | "red" | "green" | "gold" | "dark"; size?: number; count?: number; children?: ReactNode; className?: string; style?: CSSProperties;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={`round round-${tone} ${className}`} style={{ width: size, height: size, fontSize: size * 0.46, ...style }}>
      {icon}{children}
      {count !== undefined && <span className={`absolute -right-1 -top-1 min-w-6 h-6 px-1 rounded-full border-2 border-stone-950 font-display text-[15px] leading-5 ${count > 0 ? "bg-yellow-300 text-stone-900" : "bg-stone-500 text-stone-200"}`}>{count}</span>}
    </button>
  );
}

// YOUR WALLET. Money flies into it from the middle of the screen, then the number counts up.
export function Purse({ value }: { value: number }) {
  const el = useRef<HTMLSpanElement>(null), was = useRef(value);
  const [shown, setShown] = useState(value);
  const [fly, setFly] = useState<{ id: number; x: number; y: number; n: number } | null>(null);
  const [spent, setSpent] = useState<{ id: number; n: number } | null>(null);
  useEffect(() => {
    const more = value - was.current, box = el.current;
    was.current = value;
    if (!more || !box) return;
    if (more < 0) { const t = setTimeout(() => { setShown(value); setSpent({ id: Date.now(), n: -more }); }, 0); return () => clearTimeout(t); }
    const r = box.getBoundingClientRect(), s = r.width / box.offsetWidth || 1, n = Math.min(14, 5 + Math.floor(more / 120));
    const ts = [
      setTimeout(() => setFly({ id: Date.now(), n, x: (window.innerWidth / 2 - r.left) / s, y: (window.innerHeight * 0.55 - r.top) / s }), 0),
      setTimeout(() => setShown(value), 520),
      ...Array.from({ length: Math.min(7, n) }, (_, i) => setTimeout(() => sfx.tick(), 560 + i * 60)),
    ];
    return () => ts.forEach(clearTimeout);
  }, [value]);
  return (
    <span ref={el} className="purse relative">
      <span key={fly?.id ?? "still"} className={`text-[22px] ${fly ? "purse-bump" : ""}`}>💰</span><CountUp value={shown} />
      {fly && <span key={`f${fly.id}`} aria-hidden className="absolute left-5 top-1/2 pointer-events-none">{Array.from({ length: fly.n }, (_, i) => <span key={i} className="coin-fly" style={{ "--x": `${fly.x}px`, "--y": `${fly.y}px`, "--sx": `${Math.cos(i * 2.4) * (34 + (i % 4) * 16)}px`, "--sy": `${Math.sin(i * 2.4) * (34 + (i % 3) * 16)}px`, animationDelay: `${i * 42}ms` } as CSSProperties}>🪙</span>)}</span>}
      {spent && <span key={`s${spent.id}`} aria-hidden className="purse-out">−{Math.round(spent.n).toLocaleString("en-IN")}</span>}
    </span>
  );
}

// A little spark wherever your finger lands, on every screen.
export function Taps() {
  useEffect(() => {
    const spark = (e: PointerEvent) => {
      const i = document.createElement("i");
      i.className = "tap-ring"; i.style.left = `${e.clientX}px`; i.style.top = `${e.clientY}px`;
      document.body.append(i);
      setTimeout(() => i.remove(), 450);
    };
    window.addEventListener("pointerdown", spark, { passive: true });
    return () => window.removeEventListener("pointerdown", spark);
  }, []);
  return null;
}

// The shop's shutter rolls up to show the next scene.
export function Shutter() {
  useEffect(() => { sfx.shutter(); }, []);
  return <i aria-hidden className="shutter" />;
}
