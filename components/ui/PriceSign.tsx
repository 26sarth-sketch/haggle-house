// The price, on a sign hanging from the ceiling, with the auction clock as a bar along its bottom edge.
// The bar turns amber, then red under 3 seconds, and goes grey while someone is still talking.
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function PriceSign({ price, label, left, total, paused, mine }: {
  price: number; label: string; left: number; total: number; paused: boolean; mine: boolean;
}) {
  const pct = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const color = paused ? "#8f745a" : left < 3 ? "#d9483a" : left < total / 2 ? "#e0a43c" : "#7fb95a";
  return (
    <div className={`relative w-[138px] ${!paused && left < 3 && left > 0 ? "animate-throb" : ""}`}>
      <i aria-hidden className="absolute -top-4 left-6 w-0.5 h-5 bg-stone-950" /><i aria-hidden className="absolute -top-4 right-6 w-0.5 h-5 bg-stone-950" />
      <div className={`relative overflow-hidden rounded-xl border-2 bg-stone-950/95 pt-1 pb-2.5 text-center shadow-[0_6px_14px_rgba(0,0,0,0.55)] ${mine ? "border-lime-300" : "border-amber-300/70"}`}>
        <span className={`block text-[13px] font-bold leading-tight truncate px-1 ${mine ? "text-lime-200" : "text-amber-100"}`}>{label}</span>
        <span key={price} className="block animate-price font-display text-white leading-none" style={{ fontSize: price >= 10000 ? 32 : 38 }}>{price ? fmt(price) : "\u2014"}</span>
        <i aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 bg-stone-800"><i className="block h-full origin-left" style={{ background: color, transform: `scaleX(${pct})`, transition: "transform 120ms linear, background 300ms" }} /></i>
      </div>
    </div>
  );
}
