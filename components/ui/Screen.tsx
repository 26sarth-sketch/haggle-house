"use client";
// A FULL-SCREEN SCENE. The whole phone is the game: no page, no boxes, no scrolling.
// Everything inside is drawn on a canvas at least 393 x 660 (upright) or 760 x 470 (sideways), and the
// canvas is scaled to fit, so one layout works on an iPhone, a folded or opened Fold, a tablet and a laptop.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface Canvas { W: number; H: number; s: number; tall: boolean; left: number; right: number; top: number; bottom: number }

function measure(w: number, h: number, pad = [0, 0, 0, 0]): Canvas {
  const tall = w < h * 0.95;
  const s = tall ? Math.min(w / 393, h / 660) : Math.min(w / 760, h / 470);
  return { W: w / s, H: h / s, s, tall, top: pad[0] / s, right: pad[1] / s, bottom: pad[2] / s, left: pad[3] / s };
}

export default function Screen({ children, className = "", label }: { children: (c: Canvas) => ReactNode; className?: string; label: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [c, setC] = useState<Canvas>(() => measure(window.innerWidth, window.innerHeight));
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const p = getComputedStyle(el); // the notch and the home bar, as padding
      setC(measure(el.clientWidth, el.clientHeight, [p.paddingTop, p.paddingRight, p.paddingBottom, p.paddingLeft].map(parseFloat)));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Placed straight on the page, so nothing around it can move, zoom or crop it.
  return createPortal(
    <section ref={root} aria-label={label} className={`full-scene ${className}`}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: c.W, height: c.H, transform: `scale(${c.s})` }}>{children(c)}</div>
    </section>, document.body);
}

// Follow one finger. `move` gets how far it has travelled, in canvas units.
export function useFinger(s: number, on: { start?: () => void; move?: (dx: number, dy: number) => void; end: (dx: number, dy: number, quick: boolean) => void; cancel?: () => void }) {
  const from = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* some browsers refuse: the tap still counts */ }
      from.current = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
      on.start?.();
    },
    onPointerMove: (e: React.PointerEvent) => { const f = from.current; if (f && f.id === e.pointerId) on.move?.((e.clientX - f.x) / s, (e.clientY - f.y) / s); },
    onPointerUp: (e: React.PointerEvent) => {
      const f = from.current;
      if (!f || f.id !== e.pointerId) return;
      from.current = null;
      const dx = (e.clientX - f.x) / s, dy = (e.clientY - f.y) / s;
      on.end(dx, dy, Math.hypot(dx, dy) < 9 && Date.now() - f.t < 500);
    },
    onPointerCancel: () => { from.current = null; on.cancel?.(); },
  };
}
