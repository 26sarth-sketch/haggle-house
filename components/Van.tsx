"use client";
// PACK THE VAN: what you won is lying in the yard. Tap it or throw it into the back of the van
// (three things a day). Whatever stays behind is sold on the spot when you drive off.
import { useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { ItemArt } from "./Art";
import Screen, { useFinger, type Canvas } from "./ui/Screen";
import { Burst, Hand, Round } from "./ui/Fx";
import { CountUp } from "./ui/CrateReveal";
import { VAN_SPACE, type CrateItem } from "./Auction";
import { loadAlbum } from "@/lib/album";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function Van({ items, keptIdx, vanLeft, yardCash, onToggle, onDone, last }: {
  items: CrateItem[]; keptIdx: number[]; vanLeft: number; yardCash: number; onToggle: (i: number) => void; onDone: () => void; last: boolean;
}) {
  const [album] = useState(loadAlbum);
  const [gone, setGone] = useState(false);
  const [full, setFull] = useState(0); // counts the times you tried to overfill it
  const good = items.map((it, i) => ({ it, i })).filter((x) => !x.it.junk && x.it.itemToken).sort((a, b) => b.it.trueValue - a.it.trueValue);
  const used = VAN_SPACE - vanLeft;

  function go() {
    if (gone) return;
    setGone(true); sfx.whoosh(); buzz("sold");
    setTimeout(() => sfx.register(), 350);
    setTimeout(onDone, 1050);
  }
  function put(i: number) {
    if (gone) return;
    if (!keptIdx.includes(i) && keptIdx.length >= vanLeft) setFull((n) => n + 1);
    onToggle(i);
  }

  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Pack the van">
        {(c) => {
          // The van stands at the back (or on the left when sideways); the loot lies in front of it.
          const vw = c.tall ? Math.min(316, c.W - 70) : 330, vh = vw * 0.8, vx = c.tall ? (c.W - vw) / 2 : 34 + c.left, vy = c.tall ? Math.max(22 + c.top, c.H * 0.24 - vh / 2) : (c.H - vh) / 2 - 24;
          const hold = { x: vx + vw * 0.15, y: vy + vh * 0.2, w: vw * 0.7, h: vh * 0.5 };
          const n = good.length, cols = c.tall ? (n > 6 ? 4 : 3) : n > 6 ? 4 : 3, rows = Math.max(1, Math.ceil(n / cols));
          const yard = c.tall ? { x: 12, y: vy + vh + 22, w: c.W - 24, h: Math.min(300, c.H - c.bottom - 122 - (vy + vh + 22)) } : { x: vx + vw + 34, y: 40, w: Math.min(560, c.W - vx - vw - 48 - c.right), h: c.H - 40 - 124 };
          const cw = yard.w / cols, ch = yard.h / rows, size = Math.min(118, cw - 10, ch - 24);
          return (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/scenes/auction-yard.jpg" alt="" className="absolute inset-0 w-full h-full object-cover object-bottom" />
              <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(15,9,6,0.25), rgba(15,9,6,0.1) 40%, rgba(15,9,6,0.75))" }} />

              {/* The van's headlamp-yellow work light on the ground, so the loot stands out */}
              <div aria-hidden className="absolute rounded-[50%]" style={{ left: yard.x - 40, top: yard.y - 20, width: yard.w + 80, height: yard.h + 60, background: "radial-gradient(ellipse, rgba(255,214,140,0.62), rgba(255,190,100,0.25) 45%, transparent 70%)" }} />

              <motion.div className="absolute" style={{ left: vx, top: vy, width: vw, height: vh, transformOrigin: "50% 100%" }} initial={{ x: c.tall ? 0 : -500, scale: c.tall ? 0.2 : 1, opacity: c.tall ? 0 : 1 }}
                animate={gone ? { scale: 0.12, y: -vh * 0.35, x: c.tall ? -30 : 60, opacity: [1, 1, 0] } : { x: 0, scale: 1, opacity: 1 }} transition={gone ? { duration: 0.95, ease: "easeIn" } : { type: "spring", stiffness: 130, damping: 14 }}>
                <VanBack shut={gone} shake={full} />
              </motion.div>
              {!gone && Array.from({ length: VAN_SPACE }, (_, s) => {
                const left = hold.x + (s * hold.w) / VAN_SPACE;
                return <span key={s} aria-hidden className={`absolute flex items-center justify-center text-[34px] ${s < used ? "opacity-90" : "opacity-40"}`} style={{ left, top: hold.y + hold.h * 0.28, width: hold.w / VAN_SPACE, height: hold.h * 0.62 }}>{s < used ? "📦" : <i className="slot-ring" />}</span>;
              })}

              {good.map(({ it, i }, k) => {
                const at = keptIdx.indexOf(i), inVan = at >= 0;
                const home = { x: yard.x + (k % cols) * cw + (cw - size) / 2 + (c.tall ? ((k * 13) % 9) - 4 : 0), y: yard.y + Math.floor(k / cols) * ch + (ch - size - 22) / 2 };
                const s2 = Math.min(1, (hold.w / VAN_SPACE / size) * 0.96);
                const seat = { x: hold.x + ((used + at + 0.5) * hold.w) / VAN_SPACE - size / 2, y: hold.y + hold.h - size * (0.5 + s2 / 2) + 2 };
                return <Loot key={i} c={c} it={it} size={size} to={inVan ? seat : home} scale={inVan ? s2 : 1} inVan={inVan} gone={gone} fresh={!album.includes(it.emoji)} delay={k * 0.05} vanBottom={vy + vh} sideX={c.tall ? null : vx + vw} onPut={() => put(i)} />;
              })}
              {good.length > 0 && !keptIdx.length && vanLeft > 0 && !gone && <Hand move="up" className="!text-[56px]" style={{ left: yard.x + cw * 0.55, top: yard.y + ch * 0.45 }} />}

              {/* What the yard pays for the rest */}
              <div className="absolute flex items-center gap-2" style={{ left: 16 + c.left, bottom: 34 + c.bottom }}>
                <span className="relative text-[56px] leading-none">🏷️{gone && <Burst icon="💵" n={18} spread={170} drop={120} size={30} />}</span>
                <span className="big-num !text-[44px] text-lime-300">+<CountUp value={yardCash} ms={350} /></span>
              </div>
              <Round icon={last ? "🏁" : "🚐"} label={last ? "Drive off to today's results" : "Drive off to the next container"} tone="green" size={102} className={`!absolute ${keptIdx.length >= Math.min(vanLeft, good.length) ? "animate-bob" : ""}`} disabled={gone} style={{ right: 16 + c.right, bottom: 16 + c.bottom }} onClick={go} />
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}

function Loot({ c, it, size, to, scale, inVan, gone, fresh, delay, vanBottom, sideX, onPut }: {
  c: Canvas; it: CrateItem; size: number; to: { x: number; y: number }; scale: number; inVan: boolean; gone: boolean; fresh: boolean; delay: number; vanBottom: number; sideX: number | null; onPut: () => void;
}) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const finger = useFinger(c.s, {
    start: () => setDrag({ x: 0, y: 0 }),
    move: (x, y) => setDrag({ x, y }),
    end: (x, y, quick) => {
      setDrag(null);
      const over = sideX === null ? to.y + y + size / 2 < vanBottom : to.x + x + size / 2 < sideX;
      if (quick || over !== inVan) onPut(); // tapped, or dropped on the other side
    },
    cancel: () => setDrag(null),
  });
  return (
    <motion.button type="button" aria-pressed={inVan} aria-label={`${it.name}, worth ${fmt(it.trueValue)}${inVan ? ", in the van" : ""}`} {...finger} onClick={(e) => { if (e.detail === 0) onPut(); }}
      className="absolute left-0 top-0 touch-none" style={{ width: size, height: size, zIndex: drag ? 60 : inVan ? 20 : 30 }}
      initial={{ x: to.x, y: -160, scale: 0.6, opacity: 0 }}
      animate={{ x: to.x + (drag?.x ?? 0), y: to.y + (drag?.y ?? 0), scale: gone ? 0 : drag ? 1.15 : scale, opacity: gone ? 0 : 1, rotate: drag ? -6 : 0 }}
      transition={drag ? { duration: 0 } : gone ? { duration: 0.25 } : { type: "spring", stiffness: 300, damping: 21, delay: inVan || scale === 1 ? (to.y > 0 ? 0 : delay) : 0 }}>
      <span aria-hidden className="absolute -bottom-1 left-[8%] right-[8%] h-4 rounded-[50%] bg-black/60 blur-[4px]" />
      <ItemArt emoji={it.emoji} className="relative w-full h-full" style={{ fontSize: size * 0.6 }} />
      {!inVan && <span className="loot-tag loot-tag-on !top-auto !-bottom-5 !text-[17px] !leading-6">{fmt(it.trueValue)}</span>}
      {fresh && !inVan && <span aria-label="New for your collection" className="absolute -left-1 -top-2 text-[26px] animate-bob">✨</span>}
    </motion.button>
  );
}

// The back of your uncle's old van, doors open. It shakes when you try to overfill it.
function VanBack({ shut, shake }: { shut: boolean; shake: number }) {
  return (
    <div key={shake} className={`absolute inset-0 ${shake ? "animate-knock" : ""}`}>
      <span className="absolute left-[6%] right-[6%] -bottom-3 h-6 rounded-[50%] bg-black/60 blur-[6px]" />
      <span className="absolute left-[13%] bottom-[-3%] w-[13%] h-[18%] rounded-md bg-gradient-to-r from-stone-950 via-stone-700 to-stone-950" /><span className="absolute right-[13%] bottom-[-3%] w-[13%] h-[18%] rounded-md bg-gradient-to-r from-stone-950 via-stone-700 to-stone-950" />
      <div className="van-paint absolute left-[8%] right-[8%] top-0 bottom-[6%] rounded-t-[38px] rounded-b-xl" />
      <div className="absolute left-[15%] right-[15%] top-[20%] h-[50%] rounded-md overflow-hidden border-[3px] border-stone-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/scenes/room-garage.jpg" alt="" className="absolute inset-0 w-full h-full" />
        <span className="absolute inset-0 bg-gradient-to-b from-stone-950/70 via-stone-950/10 to-transparent" />
      </div>
      <span className="absolute inset-x-[22%] top-[5.5%] text-center font-display text-[21px] leading-none text-amber-200 drop-shadow-[0_2px_1px_rgba(0,0,0,0.7)]">Haggle House</span>
      {["left", "right"].map((side) => (
        <span key={side} className="van-paint absolute top-[18%] h-[56%] rounded-md border-2 border-stone-950/70 transition-all duration-200" style={{ [side]: shut ? "15%" : "-7%", width: shut ? "35%" : "17%", transform: `perspective(500px) rotateY(${shut ? 0 : side === "left" ? 28 : -28}deg)` }}>
          <i className="absolute inset-x-[16%] top-[10%] h-[34%] rounded-sm bg-gradient-to-b from-sky-200/60 to-stone-900/70 border border-stone-950/70" />
        </span>
      ))}
      {["left", "right"].map((side) => <span key={side} className="absolute bottom-[19%] w-[6%] h-[10%] rounded-sm border border-stone-950 bg-gradient-to-b from-rose-300 to-rose-600 shadow-[0_0_12px_rgba(255,90,60,0.8)]" style={{ [side]: "9.5%" }} />)}
      <span className="absolute left-[5%] right-[5%] bottom-[6%] h-[9%] rounded-md border-2 border-stone-950 bg-gradient-to-b from-stone-300 via-stone-500 to-stone-700" />
      <span className="absolute left-1/2 -translate-x-1/2 bottom-[17%] rounded border-2 border-stone-950 bg-amber-100 px-2 font-display text-[15px] leading-5 text-stone-900">D3AL</span>
    </div>
  );
}
