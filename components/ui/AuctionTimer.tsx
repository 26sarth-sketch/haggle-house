// The auction clock: a ring that shrinks around the current price. It turns amber, then red
// under 3 seconds, and goes grey (with a pause sign) while someone is still talking.
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function AuctionTimer({ price, left, total, paused, label, size = 104 }: {
  price: number; left: number; total: number; paused: boolean; label?: string; size?: number;
}) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const color = paused ? "#a8a29e" : left < 3 ? "#ef4444" : left < total / 2 ? "#f59e0b" : "#84cc16";
  return (
    <div className={`relative shrink-0 ${!paused && left < 3 && left > 0 ? "animate-throb" : ""}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_3px_0_#1d1238]" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="#1d1238" stroke="#1d1238" strokeWidth={stroke + 4} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#44403c" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset 120ms linear, stroke 300ms" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] font-black uppercase tracking-wider text-white leading-none">{label ?? (paused ? "⏸ wait" : `${Math.ceil(left)}s`)}</span>
        <span key={price} className="animate-price font-display text-white leading-none mt-0.5 drop-shadow-[0_2px_0_#000]" style={{ fontSize: price >= 10000 ? 26 : price >= 1000 ? 32 : 38 }}>{price ? fmt(price) : "—"}</span>
      </div>
    </div>
  );
}
