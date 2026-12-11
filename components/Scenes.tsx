// DRAWN SCENES: backgrounds for the game, drawn in SVG code (no image files).
import type { ReactNode } from "react";

// The shop front on the welcome screen: brick building, striped awning, sign, window, door.
export function ShopFront({ children }: { children?: ReactNode }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 360 250" className="w-full h-auto block" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb86b" /><stop offset="1" stopColor="#ff7e5f" /></linearGradient>
          <pattern id="brick" width="30" height="16" patternUnits="userSpaceOnUse">
            <rect width="30" height="16" fill="#a0442c" />
            <path d="M0 0H30M0 8H30M15 0V8M0 8V16M30 8V16" stroke="#7c2f1d" strokeWidth="1.5" />
          </pattern>
          <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9a8" /><stop offset="1" stopColor="#f4b860" /></linearGradient>
        </defs>
        <rect width="360" height="250" fill="url(#sky)" />
        <circle cx="300" cy="40" r="22" fill="#fff3c4" opacity="0.9" />
        {/* neighbouring buildings */}
        <rect x="0" y="60" width="40" height="190" fill="#5b3a2e" />
        <rect x="320" y="70" width="40" height="180" fill="#5b3a2e" />
        {/* the shop */}
        <rect x="30" y="40" width="300" height="210" fill="url(#brick)" stroke="#1c1917" strokeWidth="4" />
        {/* sign board */}
        <rect x="70" y="50" width="220" height="44" rx="8" fill="#2b1a10" stroke="#1c1917" strokeWidth="4" />
        <rect x="76" y="56" width="208" height="32" rx="5" fill="none" stroke="#d4a017" strokeWidth="2" />
        <text x="180" y="81" textAnchor="middle" fontFamily="var(--font-display)" fontSize="26" fill="#ffd54f" stroke="#1c1917" strokeWidth="1" paintOrder="stroke">HAGGLE HOUSE</text>
        {/* hanging pawn balls */}
        <path d="M312 52 L312 70" stroke="#1c1917" strokeWidth="3" />
        <circle cx="304" cy="78" r="7" fill="#f5c542" stroke="#1c1917" strokeWidth="2" />
        <circle cx="320" cy="78" r="7" fill="#f5c542" stroke="#1c1917" strokeWidth="2" />
        <circle cx="312" cy="91" r="7" fill="#f5c542" stroke="#1c1917" strokeWidth="2" />
        {/* striped awning */}
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${40 + i * 28} 104 L${68 + i * 28} 104 L${68 + i * 28} 126 Q${54 + i * 28} 136 ${40 + i * 28} 126 Z`} fill={i % 2 ? "#fff6e5" : "#e63946"} stroke="#1c1917" strokeWidth="2.5" />
        ))}
        {/* window with goods */}
        <rect x="46" y="140" width="170" height="90" rx="4" fill="url(#glass)" stroke="#1c1917" strokeWidth="4" />
        <path d="M46 196 H216" stroke="#7a4f32" strokeWidth="5" />
        <text x="70" y="188" fontSize="28">🎸</text>
        <text x="112" y="186" fontSize="24">⌚</text>
        <text x="150" y="188" fontSize="26">🏺</text>
        <text x="74" y="226" fontSize="22">📷</text>
        <text x="116" y="226" fontSize="22">💍</text>
        <text x="160" y="226" fontSize="22">🎮</text>
        <path d="M60 148 L90 148 L70 176" fill="rgba(255,255,255,0.35)" />
        {/* door */}
        <rect x="236" y="140" width="78" height="110" rx="4" fill="#3b2416" stroke="#1c1917" strokeWidth="4" />
        <rect x="246" y="150" width="58" height="44" rx="3" fill="url(#glass)" stroke="#1c1917" strokeWidth="3" />
        <rect x="252" y="200" width="46" height="18" rx="3" fill="#fff6e5" stroke="#1c1917" strokeWidth="2" />
        <text x="275" y="213" textAnchor="middle" fontFamily="var(--font-display)" fontSize="11" fill="#2e7d32">OPEN</text>
        <circle cx="304" cy="200" r="4" fill="#f5c542" />
        {/* pavement */}
        <rect x="0" y="244" width="360" height="6" fill="#57534e" />
      </svg>
      {children}
    </div>
  );
}

// The auction yard: storage units with roll-up doors, bunting, sun.
export function AuctionYard({ children }: { children?: ReactNode }) {
  return (
    <div className="relative rounded-3xl overflow-hidden border-[3px] border-stone-900" style={{ boxShadow: "0 5px 0 rgba(0,0,0,0.45)" }}>
      <svg viewBox="0 0 360 220" className="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="ysky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#e0f2fe" /></linearGradient>
        </defs>
        <rect width="360" height="220" fill="url(#ysky)" />
        <circle cx="50" cy="34" r="20" fill="#fde047" />
        <ellipse cx="250" cy="30" rx="34" ry="10" fill="#fff" opacity="0.9" />
        <ellipse cx="275" cy="24" rx="20" ry="9" fill="#fff" opacity="0.9" />
        {/* storage units */}
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${-10 + i * 95} 70)`}>
            <rect width="90" height="100" fill="#f97316" stroke="#1c1917" strokeWidth="3" />
            <rect x="8" y="12" width="74" height="88" fill={i === 1 ? "#1c1917" : "#d1d5db"} stroke="#1c1917" strokeWidth="2.5" />
            {i !== 1 && Array.from({ length: 8 }, (_, k) => <path key={k} d={`M8 ${22 + k * 10} H82`} stroke="#9ca3af" strokeWidth="2" />)}
            <rect x="30" y="2" width="30" height="8" rx="2" fill="#fff" stroke="#1c1917" strokeWidth="1.5" />
            <text x="45" y="9" textAnchor="middle" fontSize="7" fontFamily="var(--font-display)">{`#${24 + i}`}</text>
          </g>
        ))}
        {/* bunting */}
        <path d="M0 58 Q180 82 360 58" fill="none" stroke="#1c1917" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => {
          const x = 10 + i * 30;
          const y = 58 + Math.sin((i / 11) * Math.PI) * 12;
          return <path key={i} d={`M${x} ${y} L${x + 16} ${y + 1} L${x + 8} ${y + 16} Z`} fill={["#e63946", "#ffd54f", "#2a9d8f", "#7b4fa0"][i % 4]} stroke="#1c1917" strokeWidth="1.5" />;
        })}
        {/* ground */}
        <rect y="168" width="360" height="52" fill="#a8a29e" />
        <path d="M0 168 H360" stroke="#1c1917" strokeWidth="3" />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

// Shelves behind the shop counter (the haggle scene).
export function ShopShelves() {
  return (
    <svg viewBox="0 0 360 200" className="absolute inset-0 w-full h-full opacity-60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {/* window */}
      <rect x="250" y="18" width="90" height="70" rx="4" fill="#bae6fd" stroke="#1c1917" strokeWidth="3" />
      <path d="M295 18 V88 M250 53 H340" stroke="#1c1917" strokeWidth="3" />
      <path d="M258 26 L280 26 L262 46" fill="rgba(255,255,255,0.6)" />
      {/* shelves */}
      {[60, 120].map((y) => (
        <g key={y}>
          <rect x="10" y={y} width="120" height="7" fill="#4a2e14" stroke="#1c1917" strokeWidth="2" />
        </g>
      ))}
      <text x="18" y="56" fontSize="22">📻</text><text x="50" y="56" fontSize="20">🧸</text><text x="84" y="56" fontSize="22">🎺</text>
      <text x="18" y="116" fontSize="20">📚</text><text x="50" y="116" fontSize="22">🕯️</text><text x="86" y="116" fontSize="20">🎻</text>
      <rect x="230" y="120" width="120" height="7" fill="#4a2e14" stroke="#1c1917" strokeWidth="2" />
      <text x="240" y="116" fontSize="20">🪆</text><text x="276" y="116" fontSize="22">⏰</text><text x="312" y="116" fontSize="20">🥁</text>
    </svg>
  );
}
