// DRAWN SCENES: backgrounds for the game, drawn in SVG code (no image files).
import type { ReactNode } from "react";

// The shop front on the welcome screen: brick building, striped awning, sign, window, door.
export function ShopFront({ children, awning = "#e63946" }: { children?: ReactNode; awning?: string }) {
  return (
    <div className="relative">
      <svg viewBox="0 0 360 250" className="w-full h-auto block" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4db8ff" /><stop offset="1" stopColor="#c9f3ff" /></linearGradient>
          <pattern id="brick" width="30" height="16" patternUnits="userSpaceOnUse">
            <rect width="30" height="16" fill="#ff8f5c" />
            <path d="M0 0H30M0 8H30M15 0V8M0 8V16M30 8V16" stroke="#e0693a" strokeWidth="1.5" />
          </pattern>
          <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9a8" /><stop offset="1" stopColor="#f4b860" /></linearGradient>
        </defs>
        <rect width="360" height="250" fill="url(#sky)" />
        <circle cx="300" cy="40" r="22" fill="#fff3c4" opacity="0.9" />
        {/* neighbouring buildings */}
        <rect x="0" y="60" width="40" height="190" fill="#9b7bff" />
        <rect x="320" y="70" width="40" height="180" fill="#5fd13a" />
        {/* the shop */}
        <rect x="30" y="40" width="300" height="210" fill="url(#brick)" stroke="#1d1238" strokeWidth="4" />
        {/* sign board */}
        <rect x="70" y="50" width="220" height="44" rx="8" fill="#4a3cc0" stroke="#1d1238" strokeWidth="4" />
        <rect x="76" y="56" width="208" height="32" rx="5" fill="none" stroke="#d4a017" strokeWidth="2" />
        <text x="180" y="81" textAnchor="middle" fontFamily="var(--font-lilita)" fontSize="26" fill="#ffd54f" stroke="#1d1238" strokeWidth="1" paintOrder="stroke">HAGGLE HOUSE</text>
        {/* hanging pawn balls */}
        <path d="M312 52 L312 70" stroke="#1d1238" strokeWidth="3" />
        <circle cx="304" cy="78" r="7" fill="#f5c542" stroke="#1d1238" strokeWidth="2" />
        <circle cx="320" cy="78" r="7" fill="#f5c542" stroke="#1d1238" strokeWidth="2" />
        <circle cx="312" cy="91" r="7" fill="#f5c542" stroke="#1d1238" strokeWidth="2" />
        {/* striped awning */}
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${40 + i * 28} 104 L${68 + i * 28} 104 L${68 + i * 28} 126 Q${54 + i * 28} 136 ${40 + i * 28} 126 Z`} fill={i % 2 ? "#fff6e5" : awning} stroke="#1d1238" strokeWidth="2.5" />
        ))}
        {/* window with goods */}
        <rect x="46" y="140" width="170" height="90" rx="4" fill="url(#glass)" stroke="#1d1238" strokeWidth="4" />
        <path d="M46 196 H216" stroke="#7a4f32" strokeWidth="5" />
        <image href="/items/guitar.png" x="66" y="160" width="34" height="34" />
        <image href="/items/watch.png" x="108" y="160" width="34" height="34" />
        <image href="/items/vase.png" x="150" y="160" width="34" height="34" />
        <image href="/items/camera.png" x="66" y="199" width="34" height="34" />
        <image href="/items/ring.png" x="108" y="199" width="34" height="34" />
        <image href="/items/console.png" x="150" y="199" width="34" height="34" />
        <path d="M60 148 L90 148 L70 176" fill="rgba(255,255,255,0.35)" />
        {/* door */}
        <rect x="236" y="140" width="78" height="110" rx="4" fill="#2fa8c9" stroke="#1d1238" strokeWidth="4" />
        <rect x="246" y="150" width="58" height="44" rx="3" fill="url(#glass)" stroke="#1d1238" strokeWidth="3" />
        <rect x="252" y="200" width="46" height="18" rx="3" fill="#fff6e5" stroke="#1d1238" strokeWidth="2" />
        <text x="275" y="213" textAnchor="middle" fontFamily="var(--font-lilita)" fontSize="11" fill="#2e7d32">OPEN</text>
        <circle cx="304" cy="200" r="4" fill="#f5c542" />
        {/* pavement */}
        <rect x="0" y="244" width="360" height="6" fill="#57534e" />
      </svg>
      {children}
    </div>
  );
}
