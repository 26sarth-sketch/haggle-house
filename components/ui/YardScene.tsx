"use client";
// THE LIVING YARD: the cartoon world behind every screen, drawn in code. Layers slide at different
// speeds when you move your finger or mouse (parallax), clouds drift, flags sway, birds fly past,
// and the time of day moves from a bright morning on day 1 to a starry night on day 3.
import { useEffect, useRef } from "react";

// 0 morning · 1 afternoon · 2 sunset · 3 dusk · 4 night
const SKY: { top: string; low: string; hill: string; hill2: string; ground: string; line: string; shade: number; stars: number }[] = [
  { top: "#2fa8ff", low: "#bdf0ff", hill: "#6fd65a", hill2: "#48b94b", ground: "#f3cf8e", line: "#d9a95e", shade: 0, stars: 0 },
  { top: "#3d9bff", low: "#ffe9b0", hill: "#7bd04f", hill2: "#4fae45", ground: "#f5c77d", line: "#d79f52", shade: 0.04, stars: 0 },
  { top: "#7a4de0", low: "#ffa04d", hill: "#b06bb5", hill2: "#8a4da3", ground: "#e89a62", line: "#bd6e45", shade: 0.14, stars: 0.15 },
  { top: "#38208f", low: "#e86aa6", hill: "#6a3f9e", hill2: "#4f2f86", ground: "#a46a94", line: "#7c4a78", shade: 0.28, stars: 0.6 },
  { top: "#120b45", low: "#4a3fb5", hill: "#33308a", hill2: "#252371", ground: "#55509e", line: "#3d397d", shade: 0.4, stars: 1 },
];
const UNITS = ["#ff8a2b", "#27b3e8", "#ff5d73", "#48c24a", "#ffc526", "#9b5cff", "#27b3e8", "#ff8a2b"];
const FLAGS = ["#ff4d5e", "#ffcf33", "#3fa9ff", "#5fd13a", "#ff8fc0"];
const INK = "#1d1238";

function Cloud({ x, y, k, dur }: { x: number; y: number; k: number; dur: number }) {
  return (
    <g className="yard-cloud" style={{ animationDuration: `${dur}s`, animationDelay: `${-dur * (x / 1400)}s` }}>
      <g transform={`translate(0 ${y}) scale(${k})`} fill="#fff" opacity="0.92">
        <ellipse cx="0" cy="0" rx="46" ry="26" /><ellipse cx="44" cy="-16" rx="42" ry="34" /><ellipse cx="92" cy="0" rx="46" ry="26" /><rect x="-34" y="-2" width="162" height="28" rx="14" />
      </g>
    </g>
  );
}

export default function YardScene({ time }: { time: number }) {
  const root = useRef<HTMLDivElement>(null);
  const t = Math.max(0, Math.min(4, time));
  const s = SKY[t];
  const night = t >= 3;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, want = 0, now = 0;
    const move = (e: PointerEvent) => { want = (e.clientX / window.innerWidth - 0.5) * 2; if (!raf) raf = requestAnimationFrame(step); };
    const step = () => {
      now += (want - now) * 0.08;
      root.current?.style.setProperty("--px", now.toFixed(4));
      raf = Math.abs(want - now) > 0.004 ? requestAnimationFrame(step) : 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);

  const svg = "absolute inset-0 w-full h-full";
  return (
    <div ref={root} aria-hidden className="absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(180deg, ${s.top}, ${s.low} 62%)` }}>
      {/* Sky: stars, sun or moon, clouds */}
      <svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMax slice" className={`${svg} yard-layer`} style={{ ["--d" as string]: "-6px" }}>
        {s.stars > 0 && Array.from({ length: 46 }, (_, i) => <circle key={i} className={i % 3 ? "" : "yard-twinkle"} style={{ animationDelay: `${(i % 7) * 0.5}s` }} cx={(i * 211) % 1400} cy={(i * 97) % 430} r={1.5 + (i % 3)} fill="#fff" opacity={s.stars} />)}
        <g transform={`translate(${[860, 560, 480, 900, 800][t]} ${[170, 130, 400, 190, 150][t]})`}>
          {night
            ? <><circle r="110" fill="#fff" opacity="0.08" /><circle r="62" fill="#fff6cf" stroke={INK} strokeWidth="5" /><circle cx="-18" cy="-12" r="11" fill="#eadfa8" /><circle cx="20" cy="14" r="15" fill="#eadfa8" /></>
            : <><circle r="140" fill="#fff8c9" opacity="0.35" className="yard-glow" /><circle r="64" fill={t === 2 ? "#ffcf6b" : "#ffe14d"} stroke={t === 2 ? "#ff8b3d" : "#ffb31a"} strokeWidth="8" /></>}
        </g>
        <g opacity={night ? 0.25 : 1}><Cloud x={150} y={150} k={1.1} dur={90} /><Cloud x={700} y={270} k={0.75} dur={120} /><Cloud x={1100} y={90} k={1.3} dur={75} /></g>
        {!night && <g className="yard-bird" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round"><path d="M0 250q14-16 26 0q12-16 26 0" /><path d="M70 285q10-12 20 0q10-12 20 0" /></g>}
      </svg>
      {/* Hills */}
      <svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMax slice" className={`${svg} yard-layer`} style={{ ["--d" as string]: "-12px" }}>
        <path d="M-60 620Q170 400 420 560T900 520T1460 600V900H-60Z" fill={s.hill} stroke={INK} strokeWidth="5" />
        <path d="M-60 680Q260 520 560 640T1120 600T1460 660V900H-60Z" fill={s.hill2} />
      </svg>
      {/* The row of storage units, with bunting */}
      <svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMax slice" className={`${svg} yard-layer`} style={{ ["--d" as string]: "-24px" }}>
        {UNITS.map((c, i) => {
          const x = -60 + i * 190;
          return (
            <g key={i} stroke={INK} strokeWidth="6">
              <rect x={x} y="530" width="190" height="220" fill="#fff0cf" />
              <path d={`M${x - 8} 530h206l-14-40h-178z`} fill={c} />
              <rect x={x + 24} y="572" width="142" height="178" fill={c} />
              {[0, 1, 2, 3, 4].map((r) => <path key={r} d={`M${x + 27} ${602 + r * 30}h136`} strokeWidth="4" opacity="0.35" />)}
              <path d={`M${x + 30} 578h130`} stroke="#fff" strokeWidth="6" opacity="0.5" />
              <circle cx={x + 95} cy="548" r="13" fill="#ffcf33" strokeWidth="4" />
              {night && <circle cx={x + 95} cy="552" r="70" fill="#ffe27a" opacity="0.28" stroke="none" className="yard-glow" />}
            </g>
          );
        })}
        <g className="yard-sway">
          <path d="M-40 400Q330 500 700 410T1440 400" fill="none" stroke={INK} strokeWidth="4" />
          {Array.from({ length: 24 }, (_, i) => {
            const x = -20 + i * 61, y = 400 + (x < 700 ? Math.sin((x / 700) * Math.PI) * 48 : Math.sin(((x - 700) / 740) * Math.PI) * -6 + 8);
            return <path key={i} d={`M${x} ${y}h36l-18 40z`} fill={FLAGS[i % 5]} stroke={INK} strokeWidth="4" strokeLinejoin="round" />;
          })}
        </g>
      </svg>
      {/* Ground and the clutter in front */}
      <svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMax slice" className={`${svg} yard-layer`} style={{ ["--d" as string]: "-40px" }}>
        <rect x="-80" y="748" width="1560" height="200" fill={s.ground} stroke={INK} strokeWidth="6" />
        <path d="M-80 800H1480M-80 860H1480" stroke={s.line} strokeWidth="6" strokeDasharray="120 46" opacity="0.7" />
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round">
          <g transform="translate(70 660)"><rect width="130" height="120" rx="6" fill="#d9984a" /><path d="M10 10L120 110M120 10L10 110" stroke="#8a5424" /><rect width="130" height="120" rx="6" fill="none" /></g>
          <g transform="translate(120 575)"><rect width="90" height="85" rx="5" fill="#f0bc74" /><path d="M36 0V85h18V0" fill="#fff0cf" strokeWidth="4" /></g>
          <g transform="translate(1180 650)"><rect width="100" height="136" rx="18" fill="#3fa9ff" /><path d="M0 42h100M0 94h100" /><rect x="12" y="10" width="14" height="116" rx="7" fill="#fff" opacity="0.45" stroke="none" /></g>
          <g transform="translate(1080 700)"><path d="M40 0L70 84H10Z" fill="#ff8a2b" /><path d="M27 36h26l7 22H20z" fill="#fff" strokeWidth="4" /><rect y="80" width="80" height="14" rx="5" fill="#ff8a2b" /></g>
        </g>
      </svg>
      {s.shade > 0 && <div className="absolute inset-0" style={{ background: "#170d45", opacity: s.shade }} />}
    </div>
  );
}
