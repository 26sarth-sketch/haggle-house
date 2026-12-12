// The inside of the container, drawn as a cartoon 3D room: you look in through the doorway and
// see a back wall, two slanted side walls, a ceiling with a hanging bulb, and a floor that
// recedes into the distance. It's all one SVG, so it's sharp on every screen and costs nothing to load.
import type { ContainerKey } from "@/lib/game/containers";

interface Theme { back: string; side: string; sideDark: string; floor: string; floorLine: string; ceiling: string; rib: string; kind: "wood" | "ribs" | "steel" }
const THEMES: Record<ContainerKey, Theme> = {
  garage: { back: "#c98a4b", side: "#b0743a", sideDark: "#8a5a2b", floor: "#7a6a58", floorLine: "#5f5243", ceiling: "#5a3d22", rib: "#9a6430", kind: "wood" },
  storage: { back: "#efd29a", side: "#e0b874", sideDark: "#c99a55", floor: "#cbbd9e", floorLine: "#a99a7a", ceiling: "#9a7440", rib: "#d7b06c", kind: "ribs" },
  shipping: { back: "#4a82c8", side: "#3a6aa8", sideDark: "#2b5288", floor: "#5b6169", floorLine: "#464b52", ceiling: "#1f3a66", rib: "#3a6fb0", kind: "ribs" },
  vault: { back: "#a5adb9", side: "#848c98", sideDark: "#646b76", floor: "#45454d", floorLine: "#34343a", ceiling: "#2a2a30", rib: "#8d95a1", kind: "steel" },
};

// Corners of the room (viewBox 400 × 400). The back wall is the inner rectangle.
const BX0 = 78, BX1 = 322, BY0 = 46, BY1 = 250;

export default function StorageRoom({ type, dim }: { type: ContainerKey; dim?: boolean }) {
  const t = THEMES[type] ?? THEMES.storage;
  // Vertical ribs on the side walls, closer together towards the back (that's what sells the depth).
  const sideRibs = Array.from({ length: 7 }, (_, i) => BX0 * (1 - Math.pow(1 - (i + 1) / 8, 1.7)));
  const backRibs = Array.from({ length: 19 }, (_, i) => BX0 + ((BX1 - BX0) * (i + 1)) / 20);
  // Floor lines running towards the vanishing point.
  const floorRays = Array.from({ length: 9 }, (_, i) => i / 8);
  return (
    <svg viewBox="0 0 400 400" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden>
      <defs>
        <radialGradient id="bulb" cx="50%" cy="8%" r="75%">
          <stop offset="0%" stopColor="#fff6d0" stopOpacity="0.55" />
          <stop offset="45%" stopColor="#ffe9a8" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.35" />
        </radialGradient>
        <linearGradient id="floorShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="backShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity="0.18" />
          <stop offset="70%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      {/* Ceiling */}
      <polygon points={`0,0 400,0 ${BX1},${BY0} ${BX0},${BY0}`} fill={t.ceiling} />
      {/* Back wall */}
      <rect x={BX0} y={BY0} width={BX1 - BX0} height={BY1 - BY0} fill={t.back} />
      {t.kind !== "steel" && backRibs.map((x, i) => (
        <line key={i} x1={x} y1={BY0} x2={x} y2={BY1} stroke={t.rib} strokeWidth={t.kind === "wood" ? 1.2 : 3} opacity={t.kind === "wood" ? 0.5 : 0.75} />
      ))}
      {t.kind === "wood" && [0.25, 0.5, 0.75].map((f) => <line key={f} x1={BX0} y1={BY0 + (BY1 - BY0) * f} x2={BX1} y2={BY0 + (BY1 - BY0) * f} stroke={t.sideDark} strokeWidth={1.5} opacity={0.5} />)}
      {t.kind === "steel" && (
        // A wall of safe-deposit boxes
        <g>
          {Array.from({ length: 5 }, (_, r) => Array.from({ length: 8 }, (_, c) => {
            const w = (BX1 - BX0 - 18) / 8, h = (BY1 - BY0 - 30) / 5;
            const x = BX0 + 9 + c * w, y = BY0 + 8 + r * h;
            return <g key={`${r}-${c}`}><rect x={x + 1.5} y={y + 1.5} width={w - 3} height={h - 3} rx={2} fill="#b9c0cb" stroke="#5c636e" strokeWidth={1.2} /><circle cx={x + w / 2} cy={y + h / 2} r={2.2} fill="#5c636e" /></g>;
          }))}
        </g>
      )}
      <rect x={BX0} y={BY0} width={BX1 - BX0} height={BY1 - BY0} fill="url(#backShade)" />

      {/* Side walls */}
      <polygon points={`0,0 ${BX0},${BY0} ${BX0},${BY1} 0,400`} fill={t.side} />
      <polygon points={`400,0 ${BX1},${BY0} ${BX1},${BY1} 400,400`} fill={t.side} />
      {sideRibs.map((x, i) => {
        const f = x / BX0; // 0 at the doorway, 1 at the back
        const yTop = BY0 * f, yBot = 400 - (400 - BY1) * f;
        return (
          <g key={i} stroke={t.sideDark} strokeWidth={t.kind === "wood" ? 1.5 : 4 - f * 2} opacity={0.65}>
            <line x1={x} y1={yTop} x2={x} y2={yBot} />
            <line x1={400 - x} y1={yTop} x2={400 - x} y2={yBot} />
          </g>
        );
      })}
      {/* Shadow where the side walls meet the back */}
      <polygon points={`${BX0 - 10},${BY0 - 6} ${BX0},${BY0} ${BX0},${BY1} ${BX0 - 10},${BY1 + 18}`} fill="#000" opacity={0.18} />
      <polygon points={`${BX1 + 10},${BY0 - 6} ${BX1},${BY0} ${BX1},${BY1} ${BX1 + 10},${BY1 + 18}`} fill="#000" opacity={0.18} />

      {/* Floor */}
      <polygon points={`0,400 ${BX0},${BY1} ${BX1},${BY1} 400,400`} fill={t.floor} />
      {floorRays.map((f, i) => <line key={i} x1={f * 400} y1={400} x2={BX0 + f * (BX1 - BX0)} y2={BY1} stroke={t.floorLine} strokeWidth={1.2} opacity={0.6} />)}
      {[0.18, 0.42, 0.72].map((f, i) => {
        const y = BY1 + (400 - BY1) * f, inset = BX0 * (1 - f);
        return <line key={i} x1={inset} y1={y} x2={400 - inset} y2={y} stroke={t.floorLine} strokeWidth={1.2} opacity={0.5} />;
      })}
      <polygon points={`0,400 ${BX0},${BY1} ${BX1},${BY1} 400,400`} fill="url(#floorShade)" />

      {/* Edges, drawn like a cartoon */}
      <g stroke="#1c1917" strokeWidth={2.5} fill="none" opacity={0.55}>
        <line x1={0} y1={0} x2={BX0} y2={BY0} /><line x1={400} y1={0} x2={BX1} y2={BY0} />
        <line x1={0} y1={400} x2={BX0} y2={BY1} /><line x1={400} y1={400} x2={BX1} y2={BY1} />
        <rect x={BX0} y={BY0} width={BX1 - BX0} height={BY1 - BY0} />
      </g>

      {/* The hanging bulb, and its light over everything */}
      <line x1={200} y1={0} x2={200} y2={22} stroke="#1c1917" strokeWidth={1.5} />
      <circle cx={200} cy={27} r={6} fill="#fff3b0" stroke="#1c1917" strokeWidth={1.5} className="animate-flicker" />
      <rect x={0} y={0} width={400} height={400} fill="url(#bulb)" className="animate-flicker" />
      {dim && <rect x={0} y={0} width={400} height={400} fill="#0b0703" opacity={0.45} />}
    </svg>
  );
}

// A wooden crate or a taped cardboard box, drawn in 3D (front, top and side faces).
// Sealed boxes in the auction use these; tapping one with the flashlight lights it up.
export function Crate3D({ variant, lit, label, size = 58 }: { variant: number; lit?: boolean; label?: string; size?: number }) {
  const card = variant % 2 === 1;
  const c = card
    ? { front: "#d9a35f", top: "#ecc07f", side: "#b9823f", line: "#8a5a26" }
    : { front: "#c8964f", top: "#e2b66c", side: "#a2743a", line: "#6b4a22" };
  const w = 46, h = 38, d = 10; // front size and depth
  return (
    <svg width={size} height={size * ((h + d + 4) / (w + d + 4))} viewBox={`0 0 ${w + d + 4} ${h + d + 4}`} style={{ filter: lit ? "brightness(1.15) drop-shadow(0 0 6px #fde047)" : "brightness(0.85)" }} aria-hidden>
      <g stroke="#1c1917" strokeWidth={1.6} strokeLinejoin="round">
        {/* top */}
        <polygon points={`2,${d + 2} ${d + 2},2 ${w + d + 2},2 ${w + 2},${d + 2}`} fill={c.top} />
        {/* side */}
        <polygon points={`${w + 2},${d + 2} ${w + d + 2},2 ${w + d + 2},${h + 2} ${w + 2},${h + d + 2}`} fill={c.side} />
        {/* front */}
        <rect x={2} y={d + 2} width={w} height={h} fill={c.front} />
      </g>
      {card ? (
        <>
          <rect x={2 + w / 2 - 4} y={d + 2} width={8} height={h} fill="#f3e2b8" opacity={0.85} />
          <polygon points={`${2 + w / 2 - 4 + d / 2},${d / 2 + 2} ${2 + w / 2 + 4 + d / 2},${d / 2 + 2} ${2 + w / 2 + 4},${d + 2} ${2 + w / 2 - 4},${d + 2}`} fill="#f3e2b8" opacity={0.85} />
        </>
      ) : (
        <g stroke={c.line} strokeWidth={1.3} opacity={0.8}>
          <line x1={2} y1={d + 2 + h / 3} x2={w + 2} y2={d + 2 + h / 3} />
          <line x1={2} y1={d + 2 + (2 * h) / 3} x2={w + 2} y2={d + 2 + (2 * h) / 3} />
          <rect x={5} y={d + 5} width={w - 6} height={h - 6} fill="none" />
          <circle cx={6.5} cy={d + 6.5} r={1} fill={c.line} /><circle cx={w - 2.5} cy={d + 6.5} r={1} fill={c.line} />
          <circle cx={6.5} cy={d + h - 2.5} r={1} fill={c.line} /><circle cx={w - 2.5} cy={d + h - 2.5} r={1} fill={c.line} />
        </g>
      )}
      {label && (
        <text x={2 + w / 2} y={d + 2 + h / 2 + 6} textAnchor="middle" fontSize={lit ? 16 : 18} fontWeight={900} fill="#fff" stroke="#1c1917" strokeWidth={2.5} paintOrder="stroke" fontFamily="var(--font-display), sans-serif">{label}</text>
      )}
    </svg>
  );
}
