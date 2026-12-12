// One speech bubble: a bid amount and/or a short line. Or, while someone is deciding,
// "<name> is thinking" with bouncing dots. The tail points left, at the speaker's portrait.
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function SpeechBubble({ amount, text, thinking, name, tone = "white" }: {
  amount?: number; text?: string; thinking?: boolean; name?: string; tone?: "white" | "you";
}) {
  const bg = tone === "you" ? "bg-lime-200" : "bg-white";
  return (
    <div role="status" aria-live="polite" className={`relative rounded-2xl ${bg} border-[3px] border-stone-900 px-2.5 py-1 text-stone-900 shadow-[0_3px_0_#1d1238] w-max max-w-[180px]`}>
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
      <span className={`absolute -left-[9px] top-3 w-3 h-3 ${bg} border-l-[3px] border-b-[3px] border-stone-900 rotate-45`} />
    </div>
  );
}
