// Inside your pawn shop: painted wall, shelves full of stock, and a window showing the time of day.
const INK = "#1d1238";
const SKY = [["#4db8ff", "#c9f3ff"], ["#4da2ff", "#ffe9b0"], ["#8a55e0", "#ffa04d"], ["#4a2a9e", "#e86aa6"], ["#1a1157", "#4a3fb5"]];
export default function ShopInterior({ wall, time }: { wall: string; time: number }) {
  const [a, b] = SKY[Math.max(0, Math.min(4, time))];
  const row = (y: number, x: number, items: string[]) => (
    <g>
      {items.map((f, i) => <image key={f} href={`/items/${f}.png`} x={x + 6 + i * 46} y={y - 43} width="42" height="42" />)}
      <rect x={x} y={y} width={items.length * 46 + 8} height="10" rx="4" fill="#d98a3d" stroke={INK} strokeWidth="3" />
    </g>
  );
  return (
    <div aria-hidden className="absolute inset-0" style={{ background: wall }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
        {Array.from({ length: 11 }, (_, i) => <rect key={i} x={-10 + i * 40} y="-200" width="20" height="520" fill="#fff" opacity="0.09" />)}
        <g stroke={INK} strokeWidth="4">
          <rect x="262" y="66" width="112" height="92" rx="8" fill="#d98a3d" />
          <rect x="271" y="75" width="94" height="74" rx="4" fill={a} strokeWidth="3" />
          <path d="M272 124h92v24h-92z" fill={b} stroke="none" />
          <circle cx="342" cy="96" r="11" fill={time >= 3 ? "#fff6cf" : "#ffe14d"} strokeWidth="3" />
          <path d="M318 75v74M271 112h94" strokeWidth="4" />
        </g>
        {row(124, 12, ["guitar", "vase", "camera"])}
        {row(206, 12, ["radio", "telescope"])}
        {row(218, 296, ["comic", "football"])}
        <path d="M0 262h400" stroke={INK} strokeWidth="4" opacity="0.35" /><rect y="264" width="400" height="40" fill="#000" opacity="0.12" />
      </svg>
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 0%, #fff7cf66, transparent 60%)" }} />
    </div>
  );
}
