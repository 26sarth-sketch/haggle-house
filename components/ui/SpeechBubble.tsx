// One speech bubble: a bid amount and/or a short line. Or, while someone is deciding,
// "<name> is thinking" with bouncing dots. The tail points at the speaker: to the left,
// or down when a spot along the bottom edge is given.
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function SpeechBubble({ amount, text, thinking, name, tone = "white", tail }: {
  amount?: number; text?: string; thinking?: boolean; name?: string; tone?: "white" | "you"; tail?: string;
}) {
  const bg = tone === "you" ? "bg-lime-200" : "bg-[#fbf3e2]";
  return (
    <div role="status" aria-live="polite" className={`relative rounded-2xl ${bg} border border-stone-950/80 px-2.5 py-1 text-stone-900 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] w-max max-w-[180px]`}>
      {thinking ? (
        <div className="flex items-center gap-1.5 py-0.5">
          <span className="text-[13px] font-black whitespace-nowrap">{name} is thinking</span>
          <span className="flex gap-0.5" aria-hidden>
            {[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-stone-900 animate-dot" style={{ animationDelay: `${i * 0.18}s` }} />)}
          </span>
        </div>
      ) : (
        <>
          {amount ? <div className="font-display text-2xl leading-tight">💰{fmt(amount)}</div> : null}
          {text ? <div className={amount ? "text-[13px] font-bold leading-snug" : "text-[15px] font-black leading-snug"}>{text}</div> : null}
        </>
      )}
      <span className={`absolute w-3 h-3 ${bg} rotate-45 ${tail ? `-bottom-[5px] ${tail}` : "-left-[5px] top-3"}`} />
    </div>
  );
}
