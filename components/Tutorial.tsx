"use client";
// THE 30-SECOND TUTORIAL: you learn by doing. Five taps: check, bid, walk away, inspect, spot a fake.
// It's a script with fixed numbers, so it starts instantly and never waits for the AI.
import { useEffect, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Face from "./Face";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";
import { useLook, styleOf } from "./Cosmetics";
import PortraitCard from "./ui/PortraitCard";
import ShopInterior from "./ui/ShopInterior";
import SpeechBubble from "./ui/SpeechBubble";
import StorageRoom from "./ui/StorageRoom";

type Tap = "item" | "bid" | "leave" | "inspect" | "pass" | "go";
const STEPS: { say: string; tap: Tap }[] = [
  { say: "Crates go to the highest bidder. Tap the watch to see what it's worth.", tap: "item" },
  { say: "Worth about 500, and Rose only bid 200. Tap BID!", tap: "bid" },
  { say: "Rose went to 900. That's too much! Tap LEAVE.", tap: "leave" },
  { say: "Smart! Now your shop. Hank wants to sell you a ring. Tap Inspect.", tap: "inspect" },
  { say: "“G0LD” with a zero? It's a fake! Tap Pass.", tap: "pass" },
  { say: "You've got it! Finish 3 days in profit. Three fakes and you're closed.", tap: "go" },
];

function Finger() {
  return <span aria-hidden className="absolute left-[68%] top-[60%] z-30 text-4xl animate-bob pointer-events-none">👆</span>;
}

export default function Tutorial({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const [n, setN] = useState(0);
  const look = useLook();
  const step = STEPS[n];
  const shop = n >= 3;
  useEffect(() => { if (n === 2) sfx.rival(); if (n === 5) sfx.win(); }, [n]);

  function tap(what: Tap) {
    if (step.tap !== what) return;
    if (what === "bid") { sfx.bid(); buzz("bid"); } else if (what === "leave" || what === "pass") sfx.whoosh(); else sfx.pop();
    setN(n + 1);
  }
  // Only the button you need is switched on, and a finger points at it.
  const key = (what: Tap, label: string, sub: string, color: string) => (
    <div className="relative">
      <button type="button" disabled={step.tap !== what} onClick={() => tap(what)}
        className={`game-btn w-full h-[68px] -skew-x-6 rounded-xl border-[4px] border-stone-900 bg-gradient-to-b ${color} text-white shadow-[0_5px_0_#1d1238] active:translate-y-1 transition disabled:saturate-[0.25] disabled:brightness-[0.72]`}>
        <span className="font-display text-2xl leading-none drop-shadow-[0_2px_0_#1d1238]">{label}</span>
        <span className="text-[12px] font-black">{sub}</span>
      </button>
      {step.tap === what && <Finger />}
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-3 animate-pop">
        <div className="flex items-center justify-between">
          <span className="on-scene font-display !font-normal text-2xl">🎓 How to play</span>
          <button type="button" className="rounded-full border-[3px] border-stone-900 bg-white text-stone-900 font-black text-sm px-4 py-1.5 shadow-[0_3px_0_#1d1238] active:translate-y-0.5" onClick={() => { sfx.tap(); onDone(); }}>Skip</button>
        </div>
        <div className="flex gap-1.5" aria-label={`Step ${n + 1} of ${STEPS.length}`}>
          {STEPS.map((_, i) => <span key={i} className={`flex-1 h-3 rounded-full border-2 border-stone-900 ${i < n ? "bg-lime-400" : i === n ? "bg-yellow-300" : "bg-white/60"}`} />)}
        </div>

        <div className="side-by-side flex flex-col gap-3">
          <div className="relative h-[300px] wide:h-[230px] rounded-3xl border-[4px] border-stone-900 overflow-hidden shadow-[0_6px_0_#1d1238]">
            {!shop ? (
              <>
                <div className="absolute inset-0"><StorageRoom type="garage" /></div>
                <div className="absolute left-3 top-3 w-[84px] flex flex-col gap-3">
                  <div className="relative">
                    <PortraitCard who="rose" name="Rose" mood={n === 2 ? "smug" : "neutral"} act={n === 1 ? "idle" : "bid"} leading folded={false} caption={n === 2 ? "💰900" : "💰200"} />
                    {n > 0 && <div key={n} className="absolute left-full ml-3 top-1 animate-pop"><SpeechBubble amount={n === 2 ? 900 : 200} text={n === 2 ? "Not today!" : "Mine!"} /></div>}
                  </div>
                  <PortraitCard who="player" name="You" mood="neutral" act="idle" leading={false} folded={false} back={styleOf(look, "card").value} badge={styleOf(look, "badge").value} />
                </div>
                <div className="absolute right-5 bottom-3">
                  <button type="button" aria-label="Check the watch" disabled={step.tap !== "item"} onClick={() => tap("item")} className="relative block transition enabled:active:scale-110">
                    <ItemArt emoji="⌚" className={`w-32 h-32 wide:w-24 wide:h-24 ${n === 0 ? "animate-bob" : ""}`} />
                    {n === 0 && <Finger />}
                  </button>
                  {n > 0 && <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg border-[3px] border-stone-900 bg-emerald-300 text-stone-900 font-black text-[15px] px-2 animate-pop">💰400–600</span>}
                </div>
              </>
            ) : (
              <>
                <ShopInterior wall="linear-gradient(180deg,#ffd166 0%,#f5a83c 100%)" time={1} />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-counter" />
                <div className="absolute left-4 bottom-10"><Face k="hank" mood={n >= 5 ? "annoyed" : "happy"} size={150} /></div>
                {n < 5 && <div className="absolute left-[150px] top-8"><SpeechBubble amount={900} text="Real gold ring, I promise!" /></div>}
                {n < 5 ? <ItemArt emoji="💍" className="absolute right-6 bottom-6 w-24 h-24" /> : <span className="absolute right-6 bottom-10 stamp text-rose-600 border-rose-600 bg-white text-3xl animate-pop">FAKE</span>}
                {n === 4 && <span className="absolute right-3 bottom-[124px] rounded-lg border-[3px] border-stone-900 bg-amber-300 text-stone-900 font-black text-[15px] px-2 animate-pop">🔍 Stamp says “G0LD”</span>}
              </>
            )}
          </div>

          <div className="contents wide:flex flex-col gap-4">
        <motion.div key={n} initial={{ scale: 0.9, y: 8 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}
          role="status" className="order-first wide:order-none flex items-center gap-3 rounded-2xl border-[4px] border-stone-900 bg-white text-stone-900 px-3 py-2 shadow-[0_5px_0_#1d1238] min-h-[76px]">
          <span className="shrink-0 w-12 h-12 rounded-full border-[3px] border-stone-900 bg-amber-200 overflow-hidden flex items-end justify-center"><Face k="auctioneer" mood="happy" size={46} /></span>
          <p className="text-[16px] font-black leading-snug">{step.say}</p>
        </motion.div>
          {n < 3 ? <div className="grid grid-cols-[2fr_3fr] gap-2">{key("leave", "LEAVE", "drop out", "from-rose-400 via-rose-500 to-rose-700")}{key("bid", "BID", "💰 220", "from-lime-400 via-lime-500 to-emerald-600")}</div>
            : n < 5 ? <div className="grid grid-cols-2 gap-2">{key("inspect", "🔍 Inspect", "look for clues", "from-amber-400 via-amber-500 to-orange-600")}{key("pass", "🚪 Pass", "don't buy it", "from-violet-400 via-violet-500 to-violet-700")}</div>
              : <button type="button" className="btn-primary" onClick={() => { sfx.register(); onDone(); }}>{doneLabel}</button>}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
