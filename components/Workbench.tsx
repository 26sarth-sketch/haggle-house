"use client";
// THE WORKBENCH: once a day, pick a find and rub the grime off with your finger.
// The cloth wears out as you rub, so wide, tidy strokes clean more than scribbling.
// The phone only reports how clean it got; the server decides what that is worth.
import { useCallback, useEffect, useRef, useState } from "react";
import { ItemArt, itemFile } from "./Art";
import { GRADES, gradeFor, pctUp, type Grade } from "@/lib/game/restore";
import { buzz } from "@/lib/haptics";
import { sfx } from "@/lib/sound";

export interface BenchItem { token: string; name: string; emoji: string; trueValue: number }
const SIZE = 280, BRUSH = 23, N = 56; // canvas size, cloth radius, and how finely we measure
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function Workbench({ items, onRestore, onDone }: {
  items: BenchItem[];
  onRestore: (item: BenchItem, clean: number) => Promise<{ grade: Grade; trueValue: number } | null>;
  onDone: () => void;
}) {
  const [pick, setPick] = useState<BenchItem | null>(null);
  return (
    <div className="my-auto w-full max-w-md wide:max-w-3xl mx-auto flex flex-col gap-3 wide:gap-2 py-3 wide:py-1 animate-pop">
      <div className="text-center">
        <h2 className="game-title text-4xl">The workbench</h2>
        <p className="on-scene text-base">{pick ? "Wide, steady strokes clean more before the cloth wears out." : "Clean up one find today and it sells for more."}</p>
      </div>
      {pick ? <Scrub key={pick.token} item={pick} onRestore={onRestore} onDone={onDone} /> : (
        <>
          <div className="panel bg-gradient-to-b from-stone-800 to-stone-950 p-3 flex flex-wrap justify-center gap-2">
            {items.map((i) => (
              <button key={i.token} onClick={() => { sfx.tap(); setPick(i); }} className="ticket rounded-xl p-2 w-[31%] text-center transition active:translate-y-0.5">
                <ItemArt emoji={i.emoji} className="w-16 h-16 mx-auto brightness-[0.55] sepia-[0.4]" />
                <span className="block font-display text-[13px] leading-tight mt-1">{i.name}</span>
                <span className="block text-sm game-num">💰{fmt(i.trueValue)}</span>
              </button>
            ))}
          </div>
          <button className="btn-secondary font-display text-lg" onClick={onDone}>Skip and open the shop</button>
        </>
      )}
    </div>
  );
}

function Scrub({ item, onRestore, onDone }: { item: BenchItem; onRestore: (item: BenchItem, clean: number) => Promise<{ grade: Grade; trueValue: number } | null>; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cells = useRef<{ dirty: Uint8Array; total: number; left: number }>({ dirty: new Uint8Array(N * N), total: 0, left: 0 });
  const rub = useRef({ down: false, x: 0, y: 0, cloth: 1, budget: 1, squeak: 0, over: false });
  const [clean, setClean] = useState(0);
  const [cloth, setCloth] = useState(1);
  const [result, setResult] = useState<{ grade: Grade; trueValue: number } | null>(null);
  const [state, setState] = useState<"loading" | "rub" | "saving" | "done" | "failed">("loading");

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
      c.left = c.total;
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = "rgba(58,42,24,0.8)"; g.fillRect(0, 0, SIZE, SIZE);
      for (let i = 0; i < 170; i++) {
        g.fillStyle = i % 3 ? "rgba(30,20,10,0.28)" : "rgba(150,120,78,0.22)";
        g.beginPath(); g.ellipse(Math.random() * SIZE, Math.random() * SIZE, 3 + Math.random() * 18, 2 + Math.random() * 9, Math.random() * 3, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "destination-out";
      // Enough cloth to cover the item about twice over: bigger items get more.
      const area = c.total * (SIZE / N) ** 2;
      rub.current.budget = Math.max(420, (area / (BRUSH * 2)) * 2.1 + 160);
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
    let hit = false;
    for (let s = 0; s <= steps; s++) {
      const px = r.x + ((x - r.x) * s) / steps, py = r.y + ((y - r.y) * s) / steps;
      for (let cy = Math.max(0, Math.floor((py - BRUSH) / cell)); cy <= Math.min(N - 1, Math.floor((py + BRUSH) / cell)); cy++)
        for (let cx = Math.max(0, Math.floor((px - BRUSH) / cell)); cx <= Math.min(N - 1, Math.floor((px + BRUSH) / cell)); cx++) {
          const i = cy * N + cx;
          if (c.dirty[i] && Math.hypot((cx + 0.5) * cell - px, (cy + 0.5) * cell - py) <= BRUSH) { c.dirty[i] = 0; c.left--; hit = true; }
        }
    }
    r.x = x; r.y = y;
    r.cloth = Math.max(0, r.cloth - dist / r.budget);
    if (hit && performance.now() - r.squeak > 120) { r.squeak = performance.now(); sfx.rub(); }
    const now = c.total ? 1 - c.left / c.total : 0;
    setClean(now); setCloth(r.cloth);
    if (now >= 0.995 || r.cloth <= 0) finish(now);
  }

  const grade = gradeFor(clean);
  return (
    <div className="panel bg-gradient-to-b from-stone-800 to-stone-950 p-3 flex flex-col items-center gap-2.5 wide:grid wide:grid-cols-[auto_1fr] wide:gap-x-5">
      <p className="font-display text-xl wide:text-2xl text-amber-100 wide:self-end wide:col-start-2">{item.name}</p>
      <div className={`relative w-[min(280px,74vw)] wide:w-[min(440px,66dvh)] wide:col-start-1 wide:row-start-1 wide:row-span-2 aspect-square rounded-2xl bench-mat ${result ? "bench-shine" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={itemFile(item.emoji) ?? ""} alt="" draggable={false} className={`absolute inset-0 w-full h-full p-2 object-contain select-none ${state === "loading" ? "opacity-0" : ""}`} />
        <canvas ref={canvas} width={SIZE} height={SIZE} aria-label={`Rub to clean the ${item.name}`} className="absolute inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => { if (state !== "rub") return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); Object.assign(rub.current, { down: true, ...p }); wipe(p.x, p.y); }}
          onPointerMove={(e) => { if (!rub.current.down || state !== "rub") return; const p = at(e); wipe(p.x, p.y); }}
          onPointerUp={() => { rub.current.down = false; }} onPointerCancel={() => { rub.current.down = false; }} />
        {state === "rub" && clean === 0 && <span aria-hidden className="absolute left-1/2 top-1/2 text-5xl pointer-events-none bench-hint">👆</span>}
      </div>

      <div className="w-full flex flex-col gap-2.5 wide:self-start">
      {result ? (
        <div className="text-center w-full animate-pop">
          <p className="font-display text-3xl text-amber-200">{GRADES[result.grade].label}</p>
          <p className="text-lg font-semibold text-stone-100">Value 💰{fmt(item.trueValue)} to <span className="game-num text-2xl text-emerald-300">{fmt(result.trueValue)}</span></p>
          <button className="btn-go w-full mt-3" onClick={onDone}>Open the shop</button>
        </div>
      ) : state === "failed" ? (
        <div className="text-center w-full"><p className="text-rose-300 font-semibold">That didn&apos;t work. Your item is safe and unchanged.</p><button className="btn-go w-full mt-3" onClick={onDone}>Open the shop</button></div>
      ) : (
        <>
          <Bar label="Clean" value={clean} color="#5fa862" right={clean > 0 ? `+${pctUp(grade)}% value` : ""} ticks={[GRADES.fine.min, GRADES.mint.min]} />
          <Bar label="Cloth" value={cloth} color={cloth > 0.3 ? "#e0a43c" : "#d9483a"} />
          <button className="btn-secondary font-display w-full" disabled={state !== "rub"} onClick={() => finish(clean)}>{clean > 0 ? "That's clean enough" : "Let your helper do a quick wipe (+8%)"}</button>
        </>
      )}
      </div>
    </div>
  );
}

function Bar({ label, value, color, right, ticks = [] }: { label: string; value: number; color: string; right?: string; ticks?: number[] }) {
  return (
    <div className="w-full flex items-center gap-2 text-sm font-bold text-stone-100" role="meter" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span className="w-11">{label}</span>
      <span className="relative flex-1 h-4 rounded-full bg-black/60 border border-stone-950 overflow-hidden">
        <span className="absolute inset-0 origin-left" style={{ transform: `scaleX(${value})`, background: color }} />
        {ticks.map((t) => <i key={t} className="absolute inset-y-0 w-0.5 bg-amber-100/80" style={{ left: `${t * 100}%` }} />)}
      </span>
      {right !== undefined && <span className="w-[86px] text-right text-amber-200">{right}</span>}
    </div>
  );
}
