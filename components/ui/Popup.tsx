"use client";
// A dark backdrop with a pop-up card in the middle. The card has a brass header plate.
import { useLayoutEffect, useState, type ReactNode } from "react";

// Pop-ups and messages grow with the screen, like the scenes behind them.
const fit = (w: number, h: number) => (w < h * 0.95 ? Math.min(w / 393, h / 660) : Math.max(0.72, Math.min(w / 760, h / 600)));
export function useZoom() {
  const [z, setZ] = useState(1);
  useLayoutEffect(() => {
    const read = () => setZ(fit(window.innerWidth, window.innerHeight));
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return z;
}

export function Overlay({ children }: { children: ReactNode }) {
  const zoom = useZoom();
  return (
    <div className="fixed inset-0 z-[80] bg-stone-950/80 backdrop-blur-sm overflow-y-auto animate-pop">
      <div className="min-h-full flex flex-col items-center justify-center p-4">
        <div className="overlay-body w-full max-w-md flex flex-col" style={{ zoom }}>{children}</div>
      </div>
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="panel overflow-hidden bg-gradient-to-b from-stone-800 to-stone-950">
      <div className="bg-gradient-to-b from-amber-200 via-amber-400 to-amber-500 py-2 text-center font-display text-2xl text-stone-900">{title}</div>
      <div className="p-4">{children}</div>
    </div>
  );
}
