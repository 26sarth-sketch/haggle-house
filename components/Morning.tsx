"use client";
// THE MORNING AND THE EVENING: the paper lands, you flick the lucky wheel, and off you go.
// At night the day's profit counts up. No forms and no lists: one thing at a time, done with a finger.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Face from "./Face";
import Missions from "./Missions";
import { LuckyWheel, type Prize } from "./Powers";
import Screen, { useFinger, type Canvas } from "./ui/Screen";
import { Burst, Hand, Round, Purse } from "./ui/Fx";
import { CountUp } from "./ui/CrateReveal";
import type { Mission } from "@/lib/missions";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const WEATHER = ["", "🌤️", "⛅", "⛈️"];

// Three days. The marker hops along, and finished days get a tick.
export function Days({ day, done = 0 }: { day: number; done?: number }) {
  return (
    <span className="flex items-center gap-2" role="img" aria-label={`Day ${day} of 3`}>
      {[1, 2, 3].map((d) => (
        <span key={d} className={`relative flex items-center justify-center rounded-full border-[3px] border-stone-950 transition-all ${d <= done ? "bg-emerald-500" : d === day ? "bg-amber-300 animate-boing" : "bg-stone-800/90"}`} style={{ width: d === day ? 54 : 42, height: d === day ? 54 : 42, fontSize: d === day ? 30 : 22 }}>{WEATHER[d]}{d <= done && <span className="absolute -right-2 -bottom-1 text-[24px]">✅</span>}</span>
      ))}
    </span>
  );
}

export default function Morning({ day, news, customers, missions, spun, cash, muted, onMute, onPrize, onBrain, onGo, onFeedback }: {
  day: number; news: string; customers: { id: string; key: string; role: string }[]; missions: Mission[]; spun: boolean; cash: number; muted: boolean; onMute: () => void; onPrize: (p: Prize) => void; onBrain: () => void; onGo: () => void; onFeedback: () => void;
}) {
  const [step, setStep] = useState<"paper" | "wheel" | "go">("paper");
  const [won, setWon] = useState<{ icon: string; label: string } | null>(null);
  const after = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { const t = setTimeout(() => { sfx.stamp(); buzz("tap"); }, 420); return () => { clearTimeout(t); if (after.current) clearTimeout(after.current); }; }, []);
  const away = () => { if (step !== "paper") return; sfx.whoosh(); setStep(spun || day === 1 ? "go" : "wheel"); }; // Day 1 skips the wheel: one less thing to learn
  return (
    <MotionConfig reducedMotion="user">
      <Screen label={`Morning of day ${day}`} className="!bg-transparent">
        {(c) => {
          const mid = c.tall ? 152 + c.top + (c.H - c.bottom - 262 - c.top) / 2 : c.H / 2 - 6, wheel = c.tall ? Math.min(320, c.H - 400) : 316;
          return (
            <>
              <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.72), rgba(15,9,6,0.12) 34%, rgba(15,9,6,0.2) 62%, rgba(15,9,6,0.85))" }} />
              <div className="absolute z-40 flex items-center gap-2" style={{ right: 10 + c.right, top: 8 + c.top }}>
                <Purse value={cash} />
                <Round icon="🧠" label="How the AI set today's difficulty" tone="dark" size={38} onClick={() => { sfx.tap(); onBrain(); }} />
                <Round icon="💬" label="Give feedback" tone="dark" size={38} onClick={() => { sfx.tap(); onFeedback(); }} />
                <Round icon={muted ? "🔇" : "🔊"} label={muted ? "Sound on" : "Mute"} tone="dark" size={38} onClick={onMute} />
              </div>
              <div className="absolute z-30 flex flex-col items-center gap-1" style={c.tall ? { left: 0, width: c.W, top: 54 + c.top } : { left: 26 + c.left, top: 18 + c.top }}>
                <h2 className="game-title text-[58px] animate-pop">Day {day}</h2>
                <Days day={day} done={day - 1} />
              </div>

              {/* Today's customers queue up outside */}
              {customers.slice(0, 7).map((p, i, all) => (
                <motion.span key={p.id} aria-hidden className="absolute" style={{ left: (c.tall ? (c.W - (all.length - 1) * 60) / 2 : 70 + c.left + 0) + i * (c.tall ? 60 : 66) - 48, bottom: -4, zIndex: 10 + (i % 2) }} initial={{ x: -c.W }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 70, damping: 13, delay: 0.5 + i * 0.1 }}>
                  <span className="block animate-bob" style={{ animationDelay: `${i * 0.17}s` }}><Face k={p.key} mood="neutral" badged={false} size={i % 2 ? 100 : 112} /></span>
                </motion.span>
              ))}

              <AnimatePresence>
                {step === "paper" && <Paper key="paper" c={c} y={mid} news={news} onAway={away} />}
                {step === "wheel" && (
                  <motion.div key="wheel" className="absolute z-30" style={{ left: c.W / 2 - wheel / 2, top: mid - wheel / 2 + (c.tall ? 22 : 0), width: wheel, height: wheel }} initial={{ y: -c.H, rotate: -40 }} animate={{ y: 0, rotate: 0 }} exit={{ scale: 0, opacity: 0, transition: { duration: 0.3 } }} transition={{ type: "spring", stiffness: 110, damping: 13 }}>
                    {!won && <p className="badge-word absolute left-1/2 -translate-x-1/2 w-max text-center !text-[22px] z-10" style={{ top: wheel + 14 }}>Tap the wheel for a free gift</p>}
                    <div style={{ opacity: won ? 0.35 : 1, transition: "opacity 0.3s" }}><LuckyWheel size={wheel} onPrize={(p, icon, label) => { setWon({ icon, label }); onPrize(p); after.current = setTimeout(() => setStep("go"), 1500); }} /></div>
                    {won && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none" role="status">
                        <span className="relative"><Burst icon="✨" n={16} spread={180} drop={120} size={34} /></span>
                        <span className="text-[130px] leading-none spin-in drop-shadow-[0_10px_18px_rgba(0,0,0,0.7)]">{won.icon}</span>
                        <span className="big-num text-yellow-200 animate-pop !text-[46px]">{won.label}</span>
                      </div>
                    )}
                  </motion.div>
                )}
                {step === "go" && (
                  <motion.div key="go" className="absolute z-30 flex flex-col items-center gap-4" style={{ left: 0, width: c.W, top: mid - (c.tall ? (day === 1 ? 172 : 130) : 74) }} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 190, damping: 15 }}>
                    {day === 1 ? <HowADay goal={cash} /> : <Missions missions={missions} size={c.tall ? 82 : 92} />}
                    {c.tall && <Go onGo={onGo} />}
                  </motion.div>
                )}
              </AnimatePresence>
              {!c.tall && step === "go" && <div className="absolute z-40 animate-pop" style={{ right: 34 + c.right, bottom: 26 + c.bottom }}><Go onGo={onGo} /></div>}
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}

function Go({ onGo }: { onGo: () => void }) {
  return (
    <span className="flex flex-col items-center gap-2">
      <span aria-hidden className="badge-word !text-[21px]">Start the auction</span>
      <Round icon="🔨" label="Go to the morning auction" tone="green" size={124} className="animate-bob" onClick={() => { sfx.gavel(); onGo(); }}><span className="round-word !text-[30px]">Go!</span></Round>
    </span>
  );
}

// The first morning: the whole game in three lines, so nobody has to guess what a day is for.
function HowADay({ goal }: { goal: number }) {
  const steps: [string, string][] = [
    ["🔨", "Win containers at the auction"],
    ["🏪", "Sell what's inside in your shop"],
    ["🏆", `Have more than ${Math.round(goal).toLocaleString("en-IN")} coins after Day 3 to win`],
  ];
  return (
    <div className="how-day" aria-label="How a day works">
      <p className="how-day-title">How a day works</p>
      <ol className="flex flex-col gap-2">
        {steps.map(([icon, text], i) => (
          <li key={icon} className="flex items-center gap-3">
            <span className="how-day-num" aria-hidden>{i + 1}</span>
            <span className="text-[30px] leading-none" aria-hidden>{icon}</span>
            <span className="leading-tight">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// The paper spins in and slaps down. Throw it away when you've read it, or wait.
function Paper({ c, y, news, onAway }: { c: Canvas; y: number; news: string; onAway: () => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [hint, setHint] = useState(false);
  const go = useRef(onAway);
  useEffect(() => { go.current = onAway; });
  useEffect(() => {
    const a = setTimeout(() => setHint(true), 1300), b = setTimeout(() => go.current(), 2600 + news.length * 32);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [news]);
  const finger = useFinger(c.s, { move: (dx, dy) => setAt({ x: dx, y: dy }), end: (dx, dy, quick) => { setAt(null); if (quick || Math.hypot(dx, dy) > 70) onAway(); }, cancel: () => setAt(null) });
  return (
    <motion.div className="absolute z-30" style={{ left: c.W / 2 - 160, top: y - 120, width: 320 }} initial={{ scale: 0.05, rotate: -900 }} animate={{ scale: 1, rotate: -4 }} exit={{ x: c.W, y: -160, rotate: 50, transition: { duration: 0.35 } }} transition={{ duration: 0.45, ease: "easeOut" }}>
      <button type="button" {...finger} onClick={(e) => { if (e.detail === 0) onAway(); }} aria-label={`Today's news: ${news}. Tap to carry on`} className="newspaper" style={{ transform: at ? `translate(${at.x}px,${at.y}px) rotate(${at.x / 14}deg)` : undefined, transition: at ? "none" : "transform 0.25s" }}>
        <span className="newspaper-name">The Daily Haggle</span>
        <span className="newspaper-news" style={{ fontSize: news.length > 90 ? 21 : news.length > 60 ? 24 : 28 }}>{news}</span>
        <span aria-hidden className="newspaper-tap">Tap to carry on</span>
      </button>
      {hint && <Hand move="right" style={{ left: "64%", top: "80%" }} className="!text-[60px]" />}
    </motion.div>
  );
}

// THE EVENING: the profit counts up, what's left is on the shelf, and tomorrow is one tap away.
export function Evening({ day, cash, profit, lives, shelf, missions, onNext, onFeedback }: { day: number; cash: number; profit: number; lives: number; shelf: { token: string; emoji: string }[]; missions: Mission[]; onNext: () => void; onFeedback: () => void }) {
  useEffect(() => { const t = setTimeout(() => (profit > 0 ? sfx.register() : sfx.whoosh()), 500); return () => clearTimeout(t); }, [profit]);
  return (
    <MotionConfig reducedMotion="user">
      <Screen label={`Day ${day} is over`} className="!bg-transparent">
        {(c) => (
          <>
            <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.5), rgba(15,9,6,0.1) 30%, rgba(15,9,6,0.3) 60%, rgba(15,9,6,0.85))" }} />
            <div className="absolute z-40" style={{ left: 10 + c.left, top: 8 + c.top }}><span className="lots !gap-0.5" aria-label={`${lives} lives left`}>{"❤️".repeat(lives)}{"🖤".repeat(Math.max(0, 3 - lives))}</span></div>
            <div className="absolute z-40 flex items-center gap-2" style={{ right: 10 + c.right, top: 8 + c.top }}><Purse value={cash} /><Round icon="💬" label="Give feedback" tone="dark" size={38} onClick={() => { sfx.tap(); onFeedback(); }} /></div>
            <div className="absolute flex flex-col items-center" style={c.tall ? { left: 0, width: c.W, top: 62 + c.top } : { left: 30 + c.left, width: c.W * 0.4, top: 70 + c.top }}>
              <Days day={day + 1} done={day} />
              {profit > 0 && <span className="relative"><Burst n={26} spread={230} drop={460} size={36} /></span>}
              <motion.p initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 16, delay: 0.25 }} className={`big-num mt-6 !text-[84px] ${profit >= 0 ? "text-lime-300" : "text-rose-300"}`}><CountUp value={profit} sign ms={1000} /></motion.p>
              <span className="on-scene font-display !font-normal text-[22px]">{profit >= 0 ? "profit so far" : "down so far"}</span>
            </div>
            <div className="absolute flex flex-col items-center gap-6" style={c.tall ? { left: 0, width: c.W, bottom: 168 + c.bottom } : { right: 20 + c.right, width: c.W * 0.5, top: 66 + c.top }}>
              <Missions missions={missions} size={72} />
              {shelf.length > 0 && (
                <div className="plank" aria-label={`${shelf.length} things left to sell`}>
                  {shelf.slice(0, 6).map((s, i) => <motion.span key={s.token} initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 13, delay: 0.5 + i * 0.1 }}><ItemArt emoji={s.emoji} style={{ width: 56, height: 56, fontSize: 38 }} /></motion.span>)}
                  {shelf.length > 6 && <b>+{shelf.length - 6}</b>}
                </div>
              )}
            </div>
            <Round icon={WEATHER[day + 1]} label={`Start day ${day + 1}`} tone="green" size={122} className="!absolute animate-bob z-40" style={c.tall ? { left: c.W / 2 - 61, bottom: 26 + c.bottom } : { right: 34 + c.right, bottom: 24 + c.bottom }} onClick={() => { sfx.register(); onNext(); }}><span className="round-word !text-[28px]">Day {day + 1}</span></Round>
          </>
        )}
      </Screen>
    </MotionConfig>
  );
}
