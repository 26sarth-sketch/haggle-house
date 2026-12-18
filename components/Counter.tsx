"use client";
// THE SHOP COUNTER: one scene you play with your fingers.
//   Drag along the rope to set your price (their face is at their price, YOU are at yours).
//   Push the coins across to offer. Tap the item to look at it closely. Swipe the customer away to say no.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Face, { type Mood } from "./Face";
import { You } from "./Cosmetics";
import Screen, { useFinger, type Canvas } from "./ui/Screen";
import { Burst, FeedbackPill, Hand, Round, Purse } from "./ui/Fx";
import { CountUp, RarityGlow } from "./ui/CrateReveal";
import { POWER_INFO, type PowerKey, type Powers } from "./Powers";
import { rarityFor } from "@/lib/rarity";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);
const LIGHT = ["transparent", "transparent", "rgba(214,92,30,0.18)", "rgba(88,40,90,0.3)", "rgba(20,24,70,0.4)"];

export interface Deal {
  id: string; look: string; name: string; seller: boolean; patience: number; round: number;
  item: { name: string; emoji: string; visibleClue: string; hiddenClue: string };
  standing: number; first: number; paid?: number; value: number; // value only picks the glow behind the item
  line: string; inspected: boolean; xray?: boolean; charmed?: boolean; done: boolean; outcome?: "deal" | "walk"; gain?: number; canShare: boolean; // gain = profit on a sale
}

export default function Counter({ deal, waiting, day, time, wall, decor, cash, lives, combo, busy, paused, powers, bag, goals, muted, onMute, onInspect, onOffer, onPass, onPower, onShare, onBag, onBrain, onFeedback, coach, tutorial }: {
  deal: Deal | null; waiting: string[]; day: number; time: number; wall?: string; decor: string[]; cash: number; lives: number; combo: { n: number; mult: number; pop: { id: number; text: string } | null };
  busy: boolean; paused: boolean; powers: Powers; bag: number; goals: { done: number; all: number }; muted: boolean; onMute: () => void;
  onInspect: () => void; onOffer: (n: number) => void; onPass: () => void; onPower: (k: PowerKey) => void; onShare: () => void; onBag: () => void; onBrain: (() => void) | null; onFeedback?: () => void; coach?: boolean; tutorial?: boolean; // the tutorial points at the customer, and hides what you don't need yet
}) {
  const [price, setPrice] = useState<{ id: string; n: number } | null>(null); // where your finger left the marker, for this customer
  const [tried, setTried] = useState({ rope: false, offer: false, look: false }); // stop showing a hand once you've done it
  const [lens, setLens] = useState(0);
  const [way, setWay] = useState(1); // which side they leave by

  // The rope runs from the lowest price to the highest that make sense
  let lo = 10, hi = 100, cap = 100, start = 10;
  if (deal?.seller) {
    const till = Math.max(10, Math.floor(cash / 10) * 10); // never more than what's in the till
    lo = Math.min(round10(deal.first * 0.1), till); hi = Math.max(lo + 10, deal.first); cap = Math.max(lo, Math.min(till, deal.standing)); start = round10(deal.first * 0.5);
  } else if (deal) {
    lo = deal.first; hi = round10(Math.max(deal.first, deal.paid ?? 0) * 2.4); cap = hi; start = round10(Math.max(deal.first * 1.5, (deal.paid ?? 0) * 1.3));
  }
  const floor = deal && !deal.seller ? deal.standing : lo;
  const mine = Math.min(cap, Math.max(floor, price && price.id === deal?.id ? price.n : start));
  const set = (n: number) => { if (deal) setPrice({ id: deal.id, n: Math.min(cap, Math.max(floor, round10(n))) }); };

  const open = !!deal && !deal.done && !busy;
  const left = deal ? Math.max(0, deal.patience - deal.round) : 0;
  const ratio = deal && deal.patience ? left / deal.patience : 1;
  const wordy = deal?.line.length ?? 0; // a long answer is written smaller, so it never climbs over your hearts
  const mood: Mood = !deal ? "neutral" : deal.done ? (deal.outcome === "walk" ? "angry" : "happy") : busy ? "thinking" : ratio > 0.6 ? "happy" : ratio > 0.3 ? "neutral" : "annoyed";

  function offer(n = mine) {
    if (!open) return;
    setTried((t) => ({ ...t, offer: true, rope: true }));
    sfx.coin(); buzz("bid");
    onOffer(n);
  }
  function look() {
    if (!open || !deal?.seller || deal.inspected) { sfx.knock(); return; }
    setTried((t) => ({ ...t, look: true }));
    setLens((n) => n + 1); sfx.slide();
    setTimeout(onInspect, 420);
  }
  // The deal is done and you've seen the verdict: the next customer walks in by themselves.
  const go = useRef(onPass);
  useEffect(() => { go.current = onPass; });
  const over = !!deal?.done && !busy && !paused && !deal.canShare;
  const judged = !!deal?.seller && deal.outcome === "deal"; // the big REAL or FAKE stamp already told you how it went
  useEffect(() => {
    if (!over) return;
    const t = setTimeout(() => go.current(), judged ? 250 : 1500);
    return () => clearTimeout(t);
  }, [over, judged]);

  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Your shop">
        {(c) => {
          // Where the top of the counter is. On wide screens it sits lower than it used to, as on a phone:
          // the customer stands lower with room above their head, and less empty counter below.
          const bar = c.tall ? c.H - 262 - c.bottom : c.H - 152 - c.bottom;
          const imgW = c.tall ? Math.max(c.W * 1.12, bar / 1.36) : c.W, imgH = imgW * 1.7917;
          const body = c.tall ? Math.min(300, bar - 96) : Math.min(262, bar - 50), cx = c.tall ? c.W * 0.37 : c.W * 0.32;
          const itemSize = c.tall ? 146 : 150, ix = c.tall ? c.W * 0.77 : c.W * 0.55;
          return (
            <>
              <div className="absolute inset-0 bg-[#150c07]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/scenes/shop-interior.jpg" alt="" draggable={false} className="absolute max-w-none" style={{ width: imgW, height: imgH, left: (c.W - imgW) / 2, top: bar - imgH * 0.772 }} />
                {wall && <div className="absolute inset-x-0 top-0 mix-blend-soft-light opacity-50" style={{ background: wall, height: bar }} />}
                <div className="absolute inset-0 mix-blend-multiply" style={{ background: LIGHT[Math.max(0, Math.min(4, time))] }} />
                <div className="absolute inset-x-0 top-0" style={{ height: bar, background: "linear-gradient(180deg, rgba(15,9,6,0.6), transparent 40%)" }} />
                <div className="absolute inset-x-0 bottom-0" style={{ top: bar + (c.tall ? 74 : 66), background: "linear-gradient(180deg, transparent, rgba(15,9,6,0.72) 22%, rgba(15,9,6,0.94))" }} />
              </div>

              {/* Trophies from your shop level */}
              {decor.slice(0, 4).map((d, i) => <ItemArt key={i} emoji={d} className="absolute z-[6]" style={{ left: 8 + c.left + i * 40, top: bar - 40, width: 44, height: 44, fontSize: 30 }} />)}

              {/* The queue behind */}
              {waiting.slice(0, c.tall ? 2 : 4).map((k, i) => (
                <motion.div key={`${k}${waiting.length - i}`} className="absolute" initial={{ x: 90, opacity: 0 }} animate={{ x: 0, opacity: 1 }} style={{ left: (c.tall ? c.W * 0.68 : c.W * 0.66) + i * (c.tall ? 66 : 74), top: bar - (c.tall ? 136 : 128) + i * 6, zIndex: 8 - i, filter: "brightness(0.5) saturate(0.8) blur(0.6px)" }}><Face k={k} size={130} badged={false} /></motion.div>
              ))}

              {/* The customer */}
              <AnimatePresence custom={way}>
                {deal && (
                  <motion.div key={deal.id} className="absolute z-10" custom={way} variants={{ gone: (d: number) => ({ x: d * c.W, rotate: d * 9, transition: { duration: 0.35, ease: "easeIn" } }) }} style={{ left: cx - body / 2, top: bar - body + 3, width: body, height: body }}
                    initial={{ x: -c.W * 0.8, rotate: -5 }} animate={{ x: 0, rotate: 0 }} exit="gone" transition={{ type: "spring", stiffness: 120, damping: 14 }}>
                    <Customer c={c} look={deal.look} size={body} mood={mood} busy={busy} open={open} left={left} outcome={deal.done ? deal.outcome : undefined} onAway={(d) => { setWay(d); sfx.whoosh(); onPass(); }} />
                  </motion.div>
                )}
              </AnimatePresence>
              {coach && open && <Hand move="right" className="!text-[72px]" style={{ left: cx - 40, top: bar - body * 0.5 }} />}
              {deal && (
                <div className="absolute z-20 flex items-center gap-2" style={{ left: cx, top: bar + (c.tall ? 10 : 4), transform: "translateX(-50%)" }}>
                  <span className="name-tag !static !transform-none !text-[18px] !leading-7 flex items-center gap-2" aria-label={`${deal.name}, ${left} offers left`}>{deal.name}<span className="flex gap-1">{Array.from({ length: deal.patience }, (_, i) => <i key={i} className={`w-3 h-3 rounded-full border border-stone-900 transition-colors ${i < left ? (ratio > 0.6 ? "bg-[#4f9455]" : ratio > 0.3 ? "bg-[#d18a1e]" : "bg-[#c9402f] animate-pulse") : "bg-stone-900/25"}`} />)}</span></span>
                </div>
              )}

              {/* Who is who: are they selling to you or buying from you? Said in words, every time. */}
              {deal && !deal.done && (
                <span className={`role-tag ${deal.seller ? "role-buy" : "role-sell"}`} style={{ left: cx, top: bar - 36 }}>
                  {deal.seller ? "🏷️ Selling to you: buy it cheap" : "💰 Buying from you: sell it high"}
                </span>
              )}

              {/* What they say */}
              {deal && (busy && !deal.done
                ? <span className="thought !z-30 !px-5 !py-3" style={{ left: cx + body * 0.2, top: Math.max(58 + c.top, bar - body - 24) }} role="status" aria-label={`${deal.name} is thinking`}><span className="dots !h-5"><i /><i /><i /></span></span>
                : <p key={deal.line} aria-live="polite" className="bubble absolute !z-30 animate-pop leading-[1.2] text-center" style={{ fontSize: wordy > 125 ? 15 : wordy > 80 ? 17 : 19, ...(c.tall ? { left: 14, right: 74, width: "fit-content", margin: "0 auto", bottom: c.H - Math.max(150 + c.top, bar - body + 26) } : { left: cx + body * 0.56, top: 56 + c.top, maxWidth: Math.max(200, Math.min(300, c.W - 190 - c.right - (cx + body * 0.56))) }) }}>{deal.line}</p>)}

              {/* The thing on the counter: tap it for a closer look */}
              <AnimatePresence>
                {deal && !(deal.done && deal.outcome === "walk" && deal.seller) && (
                  <motion.div key={`i${deal.id}`} className="absolute z-20" style={{ left: ix - itemSize / 2, top: bar + (c.tall ? 52 : 40) - itemSize, width: itemSize, height: itemSize }}
                    initial={{ y: -140, opacity: 0, scale: 0.6 }} animate={deal.done && deal.outcome === "deal" ? (deal.seller ? { y: 330, scale: 0.6, opacity: 1 } : { x: -c.W * 0.4, y: -60, scale: 0.5, opacity: 0 }) : { y: 0, x: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} transition={{ type: "spring", stiffness: 170, damping: 16, delay: deal.done ? 0.45 : 0.25 }}>
                    <button type="button" onClick={look} aria-label={deal.seller && !deal.inspected ? `Inspect the ${deal.item.name}` : deal.item.name} className="thing absolute inset-0 isolate">
                      <span aria-hidden className="absolute -bottom-1 left-[6%] right-[6%] h-5 rounded-[50%] bg-black/60 blur-[5px] -z-10" />
                      <RarityGlow rarity={rarityFor(deal.value)} />
                      <ItemArt emoji={deal.item.emoji} className={`w-full h-full ${lens ? "animate-boing" : ""}`} style={{ fontSize: 100 }} />
                      {deal.xray !== undefined && <span className={`stamp absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 !text-[30px] !px-2 !py-0 bg-stone-950/75 ${deal.xray ? "text-rose-300 border-rose-300" : "text-emerald-300 border-emerald-300"}`}>{deal.xray ? "FAKE" : "REAL"}</span>}
                    </button>
                    {lens > 0 && !deal.inspected && <span key={lens} aria-hidden className="lens">🔍</span>}
                    {open && deal.seller && !deal.inspected && <span aria-hidden className="absolute -right-1 -top-3 text-[40px] animate-bob pointer-events-none">🔍</span>}
                    {open && deal.seller && !deal.inspected && !tried.look && <Hand className="!text-[46px]" style={{ left: "46%", top: "48%" }} />}
                  </motion.div>
                )}
              </AnimatePresence>
              {deal && !deal.done && (
                <div className="absolute z-30 flex flex-col items-end gap-1.5 pointer-events-none" style={c.tall ? { right: 10, bottom: c.H - bar + itemSize - 46 } : { left: ix + itemSize / 2 + 6, top: bar - 86 }}>
                  {deal.inspected && deal.item.hiddenClue && <p key="clue" className="scrap animate-pop !bg-yellow-200 !text-[16px] max-w-[178px]">🔍 {deal.item.hiddenClue}</p>}
                  <p className="scrap !rotate-1 max-w-[168px]">{deal.seller ? deal.item.visibleClue : `You paid ${fmt(deal.paid ?? 0)}`}</p>
                </div>
              )}

              {/* Your coins, pushed across the counter */}
              {deal && busy && !deal.done && <motion.span key={`push${deal.round}`} aria-hidden className="absolute z-30 pointer-events-none" initial={{ x: c.tall ? c.W / 2 - 40 : c.W - 130, y: c.H - 130, scale: 0.7 }} animate={{ x: cx - 20, y: bar - 14, scale: 1 }} transition={{ type: "spring", stiffness: 150, damping: 17 }}><Pile n={deal.seller ? mine / Math.max(1, deal.first) : 0} tag={fmt(mine)} /></motion.span>}

              {/* Top corners */}
              {!tutorial && <>
              <div className="absolute z-40 flex items-center gap-2" style={{ left: 10 + c.left, top: 8 + c.top }}>
                <span className="lots !gap-1" aria-label={`Level ${day}, ${lives} lives left`}><span className="text-[17px]">{["", "🌤️", "⛅", "⛈️"][day]}</span><span className="tracking-[-0.12em]">{"❤️".repeat(lives)}{"🖤".repeat(Math.max(0, 3 - lives))}</span></span>
                {combo.n > 0 && <span key={combo.n} className="combo">🔥{combo.n}{combo.mult > 1 && <small>x{combo.mult}</small>}{combo.pop && <i key={combo.pop.id} className="animate-float-up">{combo.pop.text}</i>}</span>}
              </div>
              <div className="absolute z-40 flex items-center gap-2" style={{ right: 10 + c.right, top: 8 + c.top }}>
                <Purse value={cash} />
                <Round icon={muted ? "🔇" : "🔊"} label={muted ? "Sound on" : "Mute"} tone="dark" size={38} onClick={onMute} />
              </div>
              <div className={`absolute z-40 flex items-end gap-2.5 ${c.tall ? "flex-col" : "flex-row-reverse"}`} style={{ right: 10 + c.right, top: 56 + c.top }}>
                <Round icon="📦" label={`Your shelf: ${bag} things. Missions: ${goals.done} of ${goals.all} done`} tone="dark" size={46} count={bag} onClick={() => { sfx.tap(); onBag(); }} />
                {onBrain && <Round icon="🧠" label="What the customer's AI was thinking" tone="dark" size={46} onClick={() => { sfx.tap(); onBrain(); }} />}
                {onFeedback && <FeedbackPill onClick={onFeedback} compact />}
              </div>
              </>}

              {/* Your hands */}
              {deal && !deal.done && (
                <>
                  <Rope c={c} lo={lo} hi={hi} theirs={deal.standing} mine={mine} look={deal.look} locked={!open} hint={open && !coach && !tried.rope && (tried.look || !deal.seller || deal.inspected)} x={c.tall ? 44 : c.W * 0.3} w={c.tall ? c.W - 88 : c.W * 0.42} y={c.tall ? c.H - 152 - c.bottom : c.H - 54 - c.bottom}
                    onSet={(n) => { setTried((t) => (t.rope ? t : { ...t, rope: true })); set(n); }} />
                  {/* Phones: the bottom row is a tight fit, so the side buttons are a little smaller and keep 18 from each edge, with a gap to the coins */}
                  <div className={`absolute z-40 flex items-center ${c.tall ? "gap-2" : "gap-2.5"}`} style={c.tall ? { left: 18 + c.left, bottom: 22 + c.bottom } : { left: 12 + c.left, bottom: 24 + c.bottom }}>
                    <Round icon="🚪" label={deal.seller ? "Pass" : "Refuse"} tone="red" size={c.tall ? 58 : 66} disabled={!open} onClick={() => { sfx.whoosh(); onPass(); }} />
                    {!tutorial && <Round icon={POWER_INFO[deal.seller ? "xray" : "charm"].icon} label={`${POWER_INFO[deal.seller ? "xray" : "charm"].name}: ${POWER_INFO[deal.seller ? "xray" : "charm"].what}`} tone="dark" size={c.tall ? 46 : 50} count={powers[deal.seller ? "xray" : "charm"]}
                      disabled={!open || powers[deal.seller ? "xray" : "charm"] <= 0 || (deal.seller ? deal.xray !== undefined : !!deal.charmed)} onClick={() => onPower(deal.seller ? "xray" : "charm")} />}
                  </div>
                  <div className="absolute z-40" style={c.tall ? { left: c.W / 2 - 58, bottom: 10 + c.bottom } : { right: 18 + c.right, bottom: 18 + c.bottom }}><Push c={c} amount={mine} seller={deal.seller} on={open} hint={open && !coach && tried.rope && !tried.offer} onGo={() => offer()} /></div>
                  {!tutorial && <div className={`absolute z-40 flex items-center ${c.tall ? "gap-2" : "gap-2.5"}`} style={c.tall ? { right: 18 + c.right, bottom: 22 + c.bottom } : { left: 160 + c.left, bottom: 24 + c.bottom }}>
                    {deal.seller && <Round icon={POWER_INFO.charm.icon} label={`${POWER_INFO.charm.name}: ${POWER_INFO.charm.what}`} tone="dark" size={c.tall ? 46 : 50} count={powers.charm} disabled={!open || powers.charm <= 0 || !!deal.charmed} onClick={() => onPower("charm")} />}
                    <Round icon="✅" label={`Take their price: ${fmt(deal.standing)}`} tone="cream" size={c.tall ? 58 : 66} disabled={!open || (deal.seller && deal.standing > cash)} onClick={() => { set(deal.standing); offer(deal.standing); }}><span className="round-word">{fmt(deal.standing)}</span></Round>
                  </div>}
                </>
              )}

              {/* How it ended */}
              {deal?.done && !(judged && over) && (
                <div className="absolute inset-x-0 z-50 flex flex-col items-center pointer-events-none" style={{ top: bar - body * 0.62 }}>
                  <span className={`animate-deal rounded-xl border-[6px] bg-[#f6ecd9] px-7 py-1 font-display text-[64px] leading-none shadow-[0_14px_30px_rgba(0,0,0,0.6)] ${deal.outcome === "walk" ? "border-rose-600 text-rose-600" : "border-emerald-600 text-emerald-600"}`}>{deal.outcome === "walk" ? "NO DEAL" : "DEAL!"}</span>
                  {deal.gain !== undefined && <span className={`big-num animate-pop mt-3 ${deal.gain >= 0 ? "text-lime-300" : "text-rose-300"}`}><CountUp value={deal.gain} sign ms={500} /></span>}
                  {deal.outcome === "deal" && <span className="relative"><Burst icon={deal.seller ? "🪙" : "💵"} n={deal.seller ? 12 : 24} spread={deal.seller ? 120 : 210} drop={deal.seller ? 160 : 380} size={deal.seller ? 28 : 34} /></span>}
                </div>
              )}
              {deal?.done && (deal.canShare || (over && !judged)) && (
                <div className="absolute z-50 flex items-center gap-4" style={c.tall ? { left: c.W / 2, transform: "translateX(-50%)", bottom: 22 + c.bottom } : { right: 24 + c.right, bottom: 24 + c.bottom }}>
                  {deal.canShare && <Round icon="📸" label="Share this sale" tone="gold" size={76} onClick={() => { sfx.tap(); onShare(); }} />}
                  <Round icon="➡️" label="Next customer" tone="green" size={96} disabled={busy} onClick={() => { sfx.tap(); onPass(); }} />
                </div>
              )}
              {!deal && <span className="dots dots-big absolute left-1/2 -translate-x-1/2 z-20" style={{ top: bar - 90 }}><i /><i /><i /></span>}
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}

// Swipe them off the screen to say no. Poke them and they jump.
function Customer({ c, look, size, mood, busy, open, left, outcome, onAway }: { c: Canvas; look: string; size: number; mood: Mood; busy: boolean; open: boolean; left: number; outcome?: "deal" | "walk"; onAway: (way: number) => void }) {
  const [dx, setDx] = useState<number | null>(null);
  const [poke, setPoke] = useState(0);
  const finger = useFinger(c.s, {
    start: () => { if (open) setDx(0); },
    move: (x) => { if (open) setDx(x); },
    end: (x, _, quick) => { setDx(null); if (open && Math.abs(x) > 105) onAway(Math.sign(x)); else if (quick) { setPoke((n) => n + 1); sfx.knock(); buzz("tap"); } },
    cancel: () => setDx(null),
  });
  const far = Math.min(1, Math.abs(dx ?? 0) / 105);
  return (
    <div {...finger} className="absolute inset-0 touch-none cursor-grab" style={{ transform: `translateX(${dx ?? 0}px) rotate(${(dx ?? 0) / 14}deg)`, transition: dx === null ? "transform 0.3s cubic-bezier(0.3,1.6,0.5,1)" : "none", opacity: 1 - far * 0.25 }}>
      <motion.div className="absolute inset-0 origin-bottom" animate={outcome === "walk" ? { x: [0, -12, 12, -8, 260], opacity: [1, 1, 1, 1, 0] } : outcome === "deal" ? { y: [0, -34, 0, -18, 0] } : busy ? { rotate: [-3, 3, -3], y: [0, 4, 0] } : left <= 1 ? { x: [-2, 2, -2] } : { scaleY: [1, 1.015, 1] }}
        transition={outcome === "walk" ? { duration: 1, times: [0, 0.12, 0.24, 0.4, 1] } : outcome === "deal" ? { duration: 0.7 } : { duration: busy ? 0.9 : left <= 1 ? 0.22 : 2.6, repeat: Infinity, ease: "easeInOut" }}>
        <span key={poke} className={`block ${poke ? "animate-knock" : ""}`}><Face k={look} mood={mood} size={size} badged={false} /></span>
      </motion.div>
      <span key={mood} aria-hidden className="absolute right-[8%] top-[10%] text-[44px] animate-pop drop-shadow-[0_3px_5px_rgba(0,0,0,0.6)]">{{ happy: "😄", neutral: "😐", annoyed: "😒", angry: "😠", thinking: "", smug: "😏" }[mood]}</span>
      {far > 0.15 && <span aria-hidden className="absolute left-1/2 top-[38%] -translate-x-1/2 text-[90px]" style={{ opacity: far, scale: String(0.6 + far * 0.5) }}>🚪</span>}
    </div>
  );
}

// A tug of war: their face sits at their price, YOU sit at yours. Drag anywhere along it.
function Rope({ c, lo, hi, theirs, mine, look, locked, hint, x, w, y, onSet }: { c: Canvas; lo: number; hi: number; theirs: number; mine: number; look: string; locked: boolean; hint: boolean; x: number; w: number; y: number; onSet: (n: number) => void }) {
  const at = (n: number) => Math.max(0, Math.min(1, (n - lo) / Math.max(1, hi - lo))) * w;
  const held = useRef(false), last = useRef(mine);
  const pull = (clientX: number) => {
    if (locked) return;
    const n = round10(lo + (Math.max(0, Math.min(w, clientX / c.s - x)) / w) * (hi - lo));
    if (n !== last.current) { last.current = n; if (Math.abs(n % 50) < 1) { sfx.tick(); buzz("charge"); } }
    onSet(n);
  };
  const a = at(mine), b = at(theirs);
  return (
    <div role="slider" tabIndex={0} aria-label="Your price" aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={mine} aria-disabled={locked} className="rope" style={{ left: x - 34, top: y - 34, width: w + 68, opacity: locked ? 0.6 : 1 }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); held.current = true; pull(e.clientX); }} onPointerMove={(e) => { if (held.current) pull(e.clientX); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}
      onKeyDown={(e) => { const d = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10, PageDown: -100, PageUp: 100 }[e.key]; if (d && !locked) { e.preventDefault(); onSet(mine + d); } }}>
      <i aria-hidden className="rope-line" />
      <i aria-hidden className="rope-gap" style={{ left: 34 + Math.min(a, b), width: Math.abs(b - a) }} />
      <span className="rope-them" style={{ left: 34 + b }}><b>{fmt(theirs)}</b><span><Face k={look} size={50} badged={false} /></span></span>
      <span className="rope-you" style={{ left: 34 + a }}><You size={66} /></span>
      {hint && <Hand move="side" style={{ left: 34 + a - 16, top: 34 }} className="!text-[46px]" />}
    </div>
  );
}

// Your coins (or your price, when you're selling). Tap, or push them up across the counter.
function Push({ c, amount, seller, on, hint, onGo }: { c: Canvas; amount: number; seller: boolean; on: boolean; hint: boolean; onGo: () => void }) {
  const [up, setUp] = useState<number | null>(null);
  const ended = useRef(0); // when the pointer last let go, so the click that follows doesn't offer twice
  const finger = useFinger(c.s, {
    start: () => { if (on) setUp(0); },
    move: (_, dy) => { if (on) setUp(Math.max(-20, Math.min(170, -dy))); },
    // A click (however long it's held, as long as it hardly moves) or a push up: both offer.
    end: (dx, dy) => { ended.current = Date.now(); setUp(null); if (on && (Math.hypot(dx, dy) < 14 || dy < -40)) onGo(); },
    cancel: () => setUp(null),
  });
  return (
    <div className="relative" style={{ width: 116, height: 116 }}>
      <button type="button" {...finger} onClick={() => { if (on && Date.now() - ended.current > 700) onGo(); }} aria-disabled={!on} aria-label={on ? `${seller ? "Offer" : "Ask for"} ${fmt(amount)}` : "Wait"} className={`push ${on ? "" : "push-off"}`} style={{ transform: `translateY(${-(up ?? 0)}px)`, transition: up === null ? "transform 0.25s cubic-bezier(0.3,1.6,0.5,1)" : "none" }}>
        {on ? <><b className="font-display font-normal leading-none" style={{ fontSize: amount >= 10000 ? 27 : 34 }}>{fmt(amount)}</b><span className="text-[30px] leading-none">🤝</span></> : <span className="dots"><i /><i /><i /></span>}
      </button>
      {hint && on && up === null && <Hand move="up" style={{ left: 66, top: 36 }} />}
    </div>
  );
}

// A little stack of coins: the more you pay, the taller it gets.
function Pile({ n, tag }: { n: number; tag: ReactNode }) {
  const k = n ? Math.max(2, Math.min(9, Math.round(n * 9))) : 0;
  return (
    <span className="relative block w-[60px]" style={{ height: k * 7 + 20 }}>
      {Array.from({ length: k }, (_, i) => <i key={i} className="absolute left-0 w-[46px] h-[17px] rounded-[50%] border-2 border-[#5e3d12] bg-gradient-to-b from-[#ffe9a3] to-[#d0922f]" style={{ bottom: i * 7, marginLeft: (i % 3) * 2 }} />)}
      <span className={`loot-tag loot-tag-on ${k ? "!left-[70px]" : "!left-0"} !top-auto !bottom-1 !text-[17px] !leading-6 !transform-none`}>{tag}</span>
    </span>
  );
}
