// A dark backdrop with a pop-up card in the middle. The card has a brass header plate.
import type { ReactNode } from "react";

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[80] bg-stone-950/80 backdrop-blur-sm overflow-y-auto animate-pop">
      <div className="min-h-full flex flex-col items-center justify-center p-4">
        <div className="overlay-body w-full max-w-md flex flex-col">{children}</div>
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
