// The closed door of each container, drawn to match its colour. Used big on the stage and small in the header.
import type { ContainerKey } from "@/lib/game/containers";
const INK = "#1d1238";
const PAINT: Record<ContainerKey, [string, string, string]> = {
  garage: ["#2fc6b4", "#1f9c94", "#7cebdc"], storage: ["#ff8a2b", "#e0681a", "#ffb56b"],
  shipping: ["#3f8dff", "#2766d6", "#86bbff"], vault: ["#7d88a8", "#56607f", "#b5bfda"],
};
export default function ContainerDoor({ type }: { type: ContainerKey }) {
  const [c, dark, light] = PAINT[type] ?? PAINT.storage;
  return (
    <svg viewBox="0 0 350 376" preserveAspectRatio="xMidYMax slice" className="w-full h-full block" aria-hidden>
      <rect width="350" height="376" fill={c} />
      {type === "shipping" ? (
        <>
          {Array.from({ length: 18 }, (_, i) => <g key={i}><rect x={i * 20} width="8" height="376" fill={dark} /><rect x={i * 20 + 8} width="4" height="376" fill={light} /></g>)}
          <g stroke={INK} strokeWidth="4"><path d="M175 0V376" strokeWidth="6" />{[120, 150, 200, 230].map((x) => <rect key={x} x={x - 4} y="-5" width="8" height="390" fill="#dfe6f5" strokeWidth="3" />)}<rect x="104" y="190" width="54" height="16" rx="5" fill="#ffcf33" /><rect x="192" y="190" width="54" height="16" rx="5" fill="#ffcf33" /></g>
          <g transform="translate(256 112)"><rect width="76" height="54" rx="6" fill="#fff" stroke={INK} strokeWidth="4" /><text x="38" y="38" textAnchor="middle" fontSize="28" fill={INK} fontFamily="var(--font-lilita)">HH</text></g>
        </>
      ) : type === "vault" ? (
        <g stroke={INK} strokeWidth="5">
          <circle cx="175" cy="190" r="162" fill={dark} /><circle cx="175" cy="190" r="140" fill={c} />
          {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={175 + 151 * Math.cos((i * Math.PI) / 6)} cy={190 + 151 * Math.sin((i * Math.PI) / 6)} r="6" fill={light} strokeWidth="3" />)}
          <circle cx="175" cy="190" r="96" fill={light} />
          {Array.from({ length: 3 }, (_, i) => <path key={i} d="M95 190H255" strokeWidth="18" strokeLinecap="round" transform={`rotate(${i * 60} 175 190)`} />)}
          {Array.from({ length: 3 }, (_, i) => <path key={i} d="M95 190H255" stroke="#ffcf33" strokeWidth="9" strokeLinecap="round" transform={`rotate(${i * 60} 175 190)`} />)}
          <circle cx="175" cy="190" r="28" fill="#ffcf33" />
        </g>
      ) : (
        <>
          {Array.from({ length: type === "garage" ? 5 : 12 }, (_, i) => {
            const h = type === "garage" ? 76 : 32;
            return <g key={i}><rect y={i * h} width="350" height="6" fill={light} /><rect y={i * h + h - 6} width="350" height="6" fill={dark} /><path d={`M0 ${i * h}H350`} stroke={INK} strokeWidth="3" opacity="0.5" />
              {type === "garage" && [0, 1, 2, 3].map((k) => <rect key={k} x={14 + k * 84} y={i * h + 15} width="70" height="44" rx="6" fill={i === 1 ? "#c9f3ff" : dark} stroke={INK} strokeWidth="3" />)}</g>;
          })}
          <rect x="135" y="346" width="80" height="14" rx="6" fill="#ffcf33" stroke={INK} strokeWidth="4" />
        </>
      )}
    </svg>
  );
}
