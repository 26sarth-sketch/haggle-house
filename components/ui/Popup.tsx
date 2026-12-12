// A dark backdrop with a pop-up card in the middle. The card has a riveted blue header plate.
import type { ReactNode } from "react";

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[80] bg-black/75 overflow-y-auto animate-pop">
      <div className="min-h-full flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md flex flex-col">{children}</div>
      </div>
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl border-[4px] border-stone-900 overflow-hidden shadow-[0_8px_0_#1d1238] bg-gradient-to-b from-sky-950 to-slate-950">
      <div className="relative bg-gradient-to-b from-sky-500 to-sky-700 border-b-[4px] border-stone-900 py-2 text-center font-display text-2xl text-white drop-shadow-[0_2px_0_#1d1238]">
        {["left-2 top-2", "right-2 top-2", "left-2 bottom-2", "right-2 bottom-2"].map((c) => <span key={c} className={`absolute ${c} w-2 h-2 rounded-full bg-slate-300 border border-slate-500`} />)}
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}
