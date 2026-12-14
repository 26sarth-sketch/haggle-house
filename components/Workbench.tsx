"use client";
// THE WORKBENCH: once a day, pick a find and rub the grime off with your finger.
// The cloth wears out as you rub, so wide, tidy strokes clean more than scribbling.
// The phone only reports how clean it got; the server decides what that is worth.
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { ItemArt, itemFile } from "./Art";
import Screen, { type Canvas } from "./ui/Screen";
import { Burst, Hand, Round } from "./ui/Fx";
import { CountUp, RarityGlow } from "./ui/CrateReveal";
import { GRADES, gradeFor, type Grade } from "@/lib/game/restore";
import { buzz } from "@/lib/haptics";
import { sfx } from "@/lib/sound";

export interface BenchItem { token: string; name: string; emoji: string; trueValue: number }
const SIZE = 280, BRUSH = 23, N = 56; // canvas size, cloth radius, and how finely we measure
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

// Your finds lie on the bench, filthy. Pick one up.
export default function Workbench({ items, onRestore, onDone }: {
  items: BenchItem[];
  onRestore: (item: BenchItem, clean: number) => Promise<{ grade: Grade; trueValue: number } | null>;
  onDone: () => void;
}) {
  const [pick, setPick] = useState<BenchItem | null>(null);
  const lie = items.slice(0, 8);
  return (
    <MotionConfig reducedMotion="user">
      <Screen label="The workbench" className="!bg-[#24160c]">
        {(c) => {
          const cols = lie.length <= 2 ? lie.length : c.tall ? (lie.length <= 6 ? 2 : 3) : Math.min(5, Math.ceil(lie.length / (lie.length > 4 ? 2 : 1))), rows = Math.ceil(lie.length / cols);
          const cell = Math.min((c.W - 30) / cols, (c.H - (c.tall ? 300 : 190)) / rows, 210);
          return (
            <>
              <div className="absolute inset-0 bench-mat" />
              {pick ? <Scrub key={pick.token} c={c} item={pick} onRestore={onRestore} onDone={onDone} /> : (
                <>
                  <h2 className="game-title absolute inset-x-0 text-center text-[46px]" style={{ top: (c.tall ? 58 : 16) + c.top }}>Clean one up!</h2>
                  <div className="absolute flex flex-wrap justify-center content-center" style={{ left: 8, right: 8, top: 100 + c.top, bottom: (c.tall ? 130 : 20) + c.bottom, paddingInline: (c.W - 16 - cols * cell) / 2 }}>
                    {lie.map((i, n) => (
                      <motion.button key={i.token} type="button" initial={{ y: -c.H, rotate: 90 }} animate={{ y: 0, rotate: ((n * 47) % 22) - 11 }} transition={{ type: "spring", stiffness: 120, damping: 14, delay: n * 0.08 }} onClick={() => { sfx.knock(); buzz("tap"); setPick(i); }}
                        aria-label={`Clean the ${i.name}, worth ${fmt(i.trueValue)}`} className="thing relative flex items-center justify-center" style={{ width: cell, height: cell }}>
                        <span aria-hidden className="absolute bottom-[10%] left-[14%] right-[14%] h-5 rounded-[50%] bg-black/60 blur-[6px]" />
                        <ItemArt emoji={i.emoji} className="relative brightness-[0.5] sepia-[0.45]" style={{ width: cell * 0.82, height: cell * 0.82, fontSize: cell * 0.5 }} />
                        <span className="loot-tag loot-tag-on !top-auto !bottom-2 !text-[18px] !leading-6">{fmt(i.trueValue)}</span>
                        {n === 0 && <Hand style={{ left: "52%", top: "46%" }} />}
                      </motion.button>
                    ))}
                  </div>
                  <Round icon="⏩" label="Skip and open the shop" tone="cream" size={76} className="!absolute" style={c.tall ? { left: c.W / 2 - 38, bottom: 26 + c.bottom } : { right: 24 + c.right, bottom: 24 + c.bottom }} onClick={() => { sfx.tap(); onDone(); }} />
                </>
              )}
            </>
          );
        }}
      </Screen>
    </MotionConfig>
  );
}

function Scrub({ c: cv, item, onRestore, onDone }: { c: Canvas; item: BenchItem; onRestore: (item: BenchItem, clean: number) => Promise<{ grade: Grade; trueValue: number } | null>; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cells = useRef({ dirty: new Uint8Array(N * N), shape: new Uint8Array(N * N), total: 0, left: 0 });
  const rub = useRef({ down: false, x: 0, y: 0, cloth: 1, budget: 1, squeak: 0, over: false });
  const [clean, setClean] = useState(0);
  const [cloth, setCloth] = useState(1);
  const [result, setResult] = useState<{ grade: Grade; trueValue: number } | null>(null);
  const [state, setState] = useState<"loading" | "rub" | "saving" | "done" | "failed">("loading");
  const [hand, setHand] = useState<{ x: number; y: number } | null>(null); // where the cloth is, in % of the picture
  const reached = useRef<Grade>("fair");

  // Paint the grime in the exact shape of the item.
  useEffect(() => {
    const g = canvas.current?.getContext("2d", { willReadFrequently: true });
    const src = itemFile(item.emoji);
    if (!g || !src) return;
    let gone = false;
    const img = new Image();
    img.onload = () => {
      if (gone) return;
      const k = Math.min((SIZE - 16) / img.width, (SIZE - 16) / img.height), w = img.width * k, h = img.height * k;
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
      const px = g.getImageData(0, 0, SIZE, SIZE).data, c = cells.current;
      c.total = 0;
      for (let i = 0; i < N * N; i++) {
        const x = Math.floor(((i % N) + 0.5) * (SIZE / N)), y = Math.floor((Math.floor(i / N) + 0.5) * (SIZE / N));
        c.dirty[i] = px[(y * SIZE + x) * 4 + 3] > 90 ? 1 : 0;
        c.total += c.dirty[i];
      }
      c.left = c.total; c.shape = c.dirty.slice();
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = "rgba(58,42,24,0.8)"; g.fillRect(0, 0, SIZE, SIZE);
      for (let i = 0; i < 170; i++) {
        g.fillStyle = i % 3 ? "rgba(30,20,10,0.28)" : "rgba(150,120,78,0.22)";
        g.beginPath(); g.ellipse(Math.random() * SIZE, Math.random() * SIZE, 3 + Math.random() * 18, 2 + Math.random() * 9, Math.random() * 3, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "destination-out";
      // Enough cloth to go over every cloth-sized patch of the item almost twice, so a long thin
      // necklace gets as fair a chance as a solid gold coin.
      const patch = Math.round((BRUSH * 2 * N) / SIZE), patches = new Set<number>();
      c.dirty.forEach((d, i) => { if (d) patches.add(Math.floor((i % N) / patch) + 100 * Math.floor(i / N / patch)); });
      rub.current.budget = patches.size * BRUSH * 2 * 1.75 + 200;
      setState("rub");
    };
    img.onerror = () => { if (!gone) setState("failed"); };
    img.src = src;
    return () => { gone = true; };
  }, [item.emoji]);

  const finish = useCallback(async (amount: number) => {
    if (rub.current.over) return;
    rub.current.over = true;
    setState("saving");
    const r = await onRestore(item, amount);
    if (!r) { setState("failed"); return; }
    canvas.current?.getContext("2d")?.clearRect(0, 0, SIZE, SIZE);
    setResult(r); setState("done");
    buzz("sold"); sfx.rarity(r.grade === "mint" ? "legendary" : r.grade === "fine" ? "epic" : "rare");
  }, [item, onRestore]);

  function at(e: React.PointerEvent) {
    const b = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * SIZE, y: ((e.clientY - b.top) / b.height) * SIZE };
  }
  function wipe(x: number, y: number) {
    const r = rub.current, g = canvas.current?.getContext("2d");
    if (!g || r.over) return;
    g.lineCap = "round"; g.lineWidth = BRUSH * 2; g.strokeStyle = "#000";
    g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(x + 0.01, y); g.stroke();
    const dist = Math.hypot(x - r.x, y - r.y), c = cells.current, steps = Math.max(1, Math.ceil(dist / 8)), cell = SIZE / N;
    let hit = false, on = false;
    for (let s = 0; s <= steps; s++) {
      const px = r.x + ((x - r.x) * s) / steps, py = r.y + ((y - r.y) * s) / steps;
      for (let cy = Math.max(0, Math.floor((py - BRUSH) / cell)); cy <= Math.min(N - 1, Math.floor((py + BRUSH) / cell)); cy++)
        for (let cx = Math.max(0, Math.floor((px - BRUSH) / cell)); cx <= Math.min(N - 1, Math.floor((px + BRUSH) / cell)); cx++) {
          const i = cy * N + cx;
          if (c.shape[i]) on = true;
          if (c.dirty[i] && Math.hypot((cx + 0.5) * cell - px, (cy + 0.5) * cell - py) <= BRUSH) { c.dirty[i] = 0; c.left--; hit = true; }
        }
    }
    r.x = x; r.y = y;
    r.cloth = Math.max(0, r.cloth - (dist / r.budget) * (on ? 1 : 0.2)); // rubbing the bench hardly wears it out
    if (hit && performance.now() - r.squeak > 120) { r.squeak = performance.now(); sfx.rub(); }
    const now = c.total ? 1 - c.left / c.total : 0;
    setClean(now); setCloth(r.cloth); setHand({ x: (x / SIZE) * 100, y: (y / SIZE) * 100 });
    const g2 = gradeFor(now); // each step up rings out and sparkles
    if (g2 !== reached.current) { reached.current = g2; sfx.rarity(g2 === "mint" ? "epic" : "rare"); buzz("bid"); }
    if (now >= 0.995 || r.cloth <= 0) finish(now);
  }

  const grade = gradeFor(clean), size = cv.tall ? Math.min(cv.W - 24, cv.H - 330) : Math.min(cv.H - 60, cv.W * 0.5);
  const left = cv.tall ? (cv.W - size) / 2 : 24 + cv.left, top = cv.tall ? 96 + cv.top + (cv.H - 330 - size) / 2 : (cv.H - size) / 2;
  const worth = Math.round((item.trueValue * GRADES[grade].mult) / 10) * 10;
  // It's done: admire it for a moment, then the shop opens by itself.
  const go = useRef(onDone);
  useEffect(() => { go.current = onDone; });
  useEffect(() => { if (state !== "done") return; const t = setTimeout(() => go.current(), 2600); return () => clearTimeout(t); }, [state]);
  const side = cv.tall ? { left: 22, right: 22 } : { left: left + size + 30, right: 26 + cv.right };

  return (
    <>
      <motion.div className={`absolute ${result ? "bench-shine overflow-hidden rounded-[30px]" : ""}`} style={{ left, top, width: size, height: size }} initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 190, damping: 15 }}>
        <span aria-hidden className="absolute bottom-[4%] left-[12%] right-[12%] h-8 rounded-[50%] bg-black/60 blur-[10px]" />
        {result && <RarityGlow rarity={grade === "mint" ? "legendary" : "epic"} />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={itemFile(item.emoji) ?? ""} alt="" draggable={false} className={`absolute inset-0 w-full h-full object-contain select-none ${state === "loading" ? "opacity-0" : ""}`} style={{ padding: `${(8 / SIZE) * 100}%` }} />
        <canvas ref={canvas} width={SIZE} height={SIZE} aria-label={`Rub to clean the ${item.name}`} className="absolute inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => { if (state !== "rub") return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); Object.assign(rub.current, { down: true, ...p }); wipe(p.x, p.y); }}
          onPointerMove={(e) => { if (!rub.current.down || state !== "rub") return; const p = at(e); wipe(p.x, p.y); }}
          onPointerUp={() => { rub.current.down = false; setHand(null); }} onPointerCancel={() => { rub.current.down = false; setHand(null); }} />
        {hand && state === "rub" && <span aria-hidden className="cloth" style={{ left: `${hand.x}%`, top: `${hand.y}%`, width: size * 0.27, height: size * 0.23, filter: `brightness(${0.45 + cloth * 0.6}) saturate(${0.3 + cloth * 0.7})` }} />}
        {state === "rub" && clean === 0 && <Hand move="side" className="!text-[76px]" style={{ left: "42%", top: "44%" }} />}
        {result && <span className="absolute inset-0 flex items-center justify-center pointer-events-none"><Burst icon={grade === "fair" ? "✨" : "🪙"} n={grade === "mint" ? 24 : 14} spread={200} drop={300} size={32} /><span className="verdict !text-[62px] text-amber-300 border-amber-300">{GRADES[result.grade].label.split(" ")[0].toUpperCase()}</span></span>}
      </motion.div>

      <div className="absolute flex flex-col items-center gap-3" style={{ ...side, ...(cv.tall ? { top: 14 + cv.top } : { top: 60 + cv.top }) }}>
        <span key={result ? "final" : grade} className={`big-num animate-price !text-[58px] ${grade === "fair" ? "text-amber-100" : "text-lime-300"}`}><span className="text-[40px]">💰</span> <CountUp value={result?.trueValue ?? (clean > 0 ? worth : item.trueValue)} ms={400} /></span>
      </div>
      <div className="absolute flex flex-col items-center gap-4" style={{ ...side, bottom: 26 + cv.bottom }}>
        {state === "failed" ? <p className="scrap !text-[16px]">That didn&apos;t work. Your item is safe and unchanged.</p> : !result && (
          <>
            <div className="relative w-full" role="meter" aria-label="Clean" aria-valuenow={Math.round(clean * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-9 rounded-full border-[3px] border-stone-950 bg-stone-900 overflow-hidden shadow-[0_6px_14px_rgba(0,0,0,0.6)]"><div className="h-full origin-left" style={{ transform: `scaleX(${clean})`, background: "linear-gradient(180deg,#b6f08a,#3f9a4a)" }} /></div>
              {(["fine", "mint"] as Grade[]).map((g) => <span key={g} aria-hidden className={`absolute -top-3 text-[34px] leading-none -translate-x-1/2 ${clean >= GRADES[g].min ? "animate-boing" : "grayscale brightness-75"}`} style={{ left: `${GRADES[g].min * 100 - (g === "mint" ? 1 : 0)}%` }}>{g === "mint" ? "💎" : "⭐"}</span>)}
            </div>
            <span className="flex gap-2" role="img" aria-label={`Cloth ${Math.round(cloth * 100)}% left`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} aria-hidden className={`cloth !static !transform-none transition-all duration-300 ${cloth * 5 > n - 1 ? "" : "opacity-20 grayscale"}`} style={{ width: 38, height: 30 }} />)}</span>
          </>
        )}
        {!result && state !== "failed" ? <Round icon="✅" label={clean > 0 ? "That's clean enough" : "Let your helper do a quick wipe"} tone="green" size={82} disabled={state !== "rub"} onClick={() => finish(clean)} />
          : <Round icon="🏪" label="Open the shop" tone="green" size={104} className="animate-bob" onClick={() => { sfx.register(); onDone(); }} />}
      </div>
    </>
  );
}
