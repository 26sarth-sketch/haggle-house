"use client";
// THE 30-SECOND TUTORIAL: you learn each move by doing it once, on the same controls as the real game.
// Pull the door, tap, push to bid, drop out, look closely, swipe away, drag the rope, push the coins.
// It's a script with fixed numbers, so it starts instantly and never waits for the AI.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Counter, { type Deal } from "./Counter";
import Face from "./Face";
import { START_POWERS } from "./Powers";
import Verdict from "./Verdict";
import BidPaddle from "./ui/BidPaddle";
import ContainerDoor from "./ui/ContainerDoor";
import Crowd, { type Act } from "./ui/Crowd";
import Screen, { useFinger, type Canvas } from "./ui/Screen";
import { Burst, Hand, Round } from "./ui/Fx";
import StorageRoom, { Heap, RoomLight } from "./ui/StorageRoom";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

type Step = "door" | "look" | "bid" | "leave" | "fake" | "real" | "end";
const ORDER: Step[] = ["door", "look", "bid", "leave", "fake", "real", "end"];

const RING: Deal = { id: "ring", look: "hank", name: "Hank", seller: true, patience: 4, round: 0, item: { name: "gold ring", emoji: "💍", visibleClue: "Very shiny", hiddenClue: "Stamp says G0LD" }, standing: 900, first: 900, value: 900, line: "Real gold, partner! Only 900!", inspected: false, done: false, canShare: false };
const TYPEWRITER: Deal = { id: "typewriter", look: "rose", name: "Rose", seller: true, patience: 4, round: 0, item: { name: "typewriter", emoji: "⌨️", visibleClue: "Ribbon is dry", hiddenClue: "Serial number matches" }, standing: 800, first: 800, value: 700, line: "My old typewriter. 800, dear?", inspected: true, done: false, canShare: false };

export default function Tutorial({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>("door");
  const [deal, setDeal] = useState<Deal>(RING);
  const [fake, setFake] = useState(false); // the FAKE stamp is on screen
  const n = ORDER.indexOf(step);
  const skip = <Round icon="⏩" label="Skip the tutorial" tone="dark" size={46} onClick={() => { sfx.tap(); onDone(); }} />;

  if (step === "fake" || step === "real") {
    return (
      <>
        <Counter deal={deal} waiting={step === "fake" ? ["rose"] : []} day={1} time={1} decor={[]} cash={5000} lives={3} combo={{ n: 0, mult: 1, pop: null }} busy={deal.done} paused={fake} powers={{ ...START_POWERS, xray: 0, charm: 0 }} bag={0} goals={{ done: 0, all: 0 }} muted={false} onMute={onDone} tutorial
          coach={step === "fake" && deal.inspected} onInspect={() => { sfx.pop(); setDeal((d) => ({ ...d, inspected: true, line: "Er… it's… vintage!" })); }}
          onOffer={() => {
            if (step === "fake") { sfx.buzzer(); setDeal((d) => ({ ...d, line: d.inspected ? "You read the stamp, right?" : "Ha! Look closer first." })); return; }
            sfx.stamp(); buzz("sold");
            setDeal((d) => ({ ...d, done: true, outcome: "deal", line: "Done, dear!" }));
            setTimeout(() => setStep("end"), 1500);
          }}
          onPass={() => { if (step === "fake") { setFake(true); sfx.win(); } }} onPower={() => {}} onShare={() => {}} onBag={() => {}} onBrain={null} />
        {fake && <Verdict reveal={{ emoji: "💍", name: "gold ring", fake: true, value: 10, kind: "passed", stars: 150 }} onClose={() => { setFake(false); setDeal(TYPEWRITER); setStep("real"); }} />}
        <Screen label="Tutorial progress" className="!bg-transparent pointer-events-none !z-[66]">{(c) => <div className="absolute flex items-center gap-3 pointer-events-auto" style={{ left: 12 + c.left, top: 8 + c.top }}>{skip}<Pips n={n} /></div>}</Screen>
      </>
    );
  }
  return (
    <MotionConfig reducedMotion="user">
      {step === "end" ? <End onDone={onDone} /> : <Yard step={step} onStep={setStep} skip={skip} n={n} />}
    </MotionConfig>
  );
}

const Pips = ({ n }: { n: number }) => <span className="lots" role="img" aria-label={`Step ${n + 1} of ${ORDER.length}`}>{ORDER.map((s, i) => <i key={s} className={i < n ? "done" : i === n ? "now" : ""} />)}</span>;

// The auction half: one container, one rival, one watch worth about 500.
function Yard({ step, onStep, skip, n }: { step: Step; onStep: (s: Step) => void; skip: ReactNode; n: number }) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(200);
  const [act, setAct] = useState<Act>("idle");
  const [mine, setMine] = useState(false); // your bid is the highest, for a moment
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout); }, []);
  const later = (ms: number, go: () => void) => { timers.current.push(setTimeout(go, ms)); };
  const say = step === "door" ? (open ? "Wow!" : "Pull it up!") : step === "look" ? "What's it worth? Tap!" : step === "bid" ? (mine ? "Lovely!" : "Push up to bid!") : "900? Too much!";

  function pull() { if (open) return; setOpen(true); sfx.whoosh(); later(700, () => onStep("look")); }
  function bid(amount: number) {
    if (mine || step !== "bid") return;
    setMine(true); setPrice(amount); sfx.bid(); buzz("bid");
    later(900, () => setAct("think"));
    later(1800, () => { setAct("bid"); setPrice(900); setMine(false); sfx.rival(); onStep("leave"); });
  }
  return (
    <Screen label="How to play: the auction">
      {(c) => <YardPicture c={c} {...{ step, open, price, act, mine, say, pull, bid, skip, n }} onLook={() => { if (step !== "look") return; sfx.pop(); later(650, () => onStep("bid")); }} onLeave={() => { sfx.whoosh(); onStep("fake"); }} />}
    </Screen>
  );
}

function YardPicture({ c, step, open, price, act, mine, say, pull, bid, skip, n, onLook, onLeave }: {
  c: Canvas; step: Step; open: boolean; price: number; act: Act; mine: boolean; say: string; pull: () => void; bid: (n: number) => void; skip: ReactNode; n: number; onLook: () => void; onLeave: () => void;
}) {
  const [lift, setLift] = useState(0);
  const [seen, setSeen] = useState(false);
  const finger = useFinger(c.s, { move: (_, dy) => { if (!open) setLift(Math.max(0, Math.min(80, (-dy / c.H) * 150))); }, end: (_, dy, quick) => { setLift(0); if (quick || dy < -40) pull(); }, cancel: () => setLift(0) });
  const floor = c.tall ? c.H - 240 - c.bottom : c.H - 110 - c.bottom, size = c.tall ? 190 : 170, bidding = step === "bid" || step === "leave";
  return (
    <>
      <div className="absolute inset-0 overflow-hidden"><StorageRoom type="garage" />
        <Heap type="garage" width={c.W} height={Math.min(430, floor - (c.tall ? 110 : 60))} bottom={c.H - floor - 6} />
        <div className="absolute inset-x-0 bottom-0" style={{ height: c.H - floor + 90, background: "linear-gradient(0deg, rgba(10,5,2,0.92) 20%, transparent)" }} />
        <RoomLight width={c.W} floor={floor} />
      </div>
      <button type="button" aria-label="Check the watch" onClick={() => { setSeen(true); onLook(); }} className="thing absolute z-10" style={{ left: c.W / 2 - size / 2, top: floor - size, width: size, height: size }}>
        <span aria-hidden className="absolute -bottom-1 left-[10%] right-[10%] h-5 rounded-[50%] bg-black/60 blur-[5px]" />
        <span className={`goods relative block ${seen ? "animate-boing" : ""}`}><ItemArt emoji="⌚" style={{ width: size, height: size, fontSize: 120 }} /></span>
        {seen && <span className="loot-tag loot-tag-on !top-auto !-bottom-2 !text-[22px] !leading-[30px]">400–600</span>}
        {step === "look" && !seen && <Hand style={{ left: "55%", top: "50%" }} className="!text-[70px]" />}
      </button>
      {bidding && (
        <>
          <Crowd people={[{ key: "rose", look: "rose", name: "Rose", mood: step === "leave" ? "smug" : "neutral", act, leading: !mine, out: false, price }]} x={[c.tall ? c.W * 0.26 : c.W * 0.3]} bottom={c.tall ? 124 : 0} size={c.tall ? 132 : 120} />
          <div className={`hang-sign ${mine ? "hang-mine" : ""}`} style={c.tall ? { right: 12 + c.right, top: 54 + c.top } : { left: c.W / 2 - 66, top: 22 + c.top }}><b key={price} className="animate-price" style={{ fontSize: 44 }}>{price}</b></div>
          <div className="absolute z-[80]" style={{ left: 14 + c.left, bottom: 24 + c.bottom }}>
            <Round icon="✋" label="Drop out" tone="red" size={step === "leave" ? 92 : 70} disabled={step !== "leave"} className={step === "leave" ? "animate-throb" : ""} onClick={onLeave}><span className="round-word">Out</span></Round>
            {step === "leave" && <Hand style={{ left: 50, top: 40 }} className="!text-[64px]" />}
          </div>
          <div className="absolute z-[80]" style={{ right: 8 + c.right, bottom: 4 + c.bottom }}><BidPaddle high={price} step={20} cash={5000} left={10} total={10} scale={c.s} hint onBid={bid} state={step === "bid" ? (mine ? "winning" : "go") : "wait"} /></div>
        </>
      )}
      <div {...finger} className={`absolute inset-0 z-[75] touch-none ${open ? "pointer-events-none" : ""}`} style={{ transform: `translateY(${open ? -102 : -lift}%)`, transition: lift ? "none" : "transform 0.6s cubic-bezier(0.5,0,0.4,1)" }}>
        <ContainerDoor type="garage" /><div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(10,5,2,0.6))" }} />
        {!open && <Hand move="up" style={{ left: "50%", top: "62%" }} className="!text-[84px]" />}
      </div>
      <div className="caller" style={{ left: c.left - 4, top: 50 + c.top }}><Face k="auctioneer" mood="neutral" badged={false} size={c.tall ? 98 : 104} className="animate-bob" /></div>
      <p key={say} aria-live="polite" className="bubble bubble-left absolute z-[88] text-[22px] leading-tight !font-display animate-pop" style={{ left: 102 + c.left, top: 62 + c.top, maxWidth: c.tall ? (bidding ? c.W - 250 : c.W - 120) : 220 }}>{say}</p>
      <div className="absolute z-[90] flex items-center gap-3" style={{ left: 12 + c.left, top: 8 + c.top }}>{skip}<Pips n={n} /></div>
    </>
  );
}

function End({ onDone }: { onDone: () => void }) {
  useEffect(() => { sfx.win(); buzz("win"); }, []);
  return (
    <Screen label="You're ready" className="!bg-transparent">
      {(c) => (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-stone-950/60">
          <span className="relative"><Burst n={28} spread={240} drop={440} size={36} /></span>
          <span className="spin-in"><ItemArt emoji="👑" style={{ width: c.tall ? 190 : 130, height: c.tall ? 190 : 130, fontSize: 120 }} /></span>
          <h2 className="game-title text-[54px]">You&apos;re ready!</h2>
          <span className="flex items-center gap-2 font-display text-[24px] text-amber-100"><span className="text-[34px]">💔</span> 3 fakes and you&apos;re closed</span>
          <Round icon="▶️" label="Start playing" tone="green" size={118} className="animate-bob mt-2" onClick={() => { sfx.register(); onDone(); }} />
        </div>
      )}
    </Screen>
  );
}
