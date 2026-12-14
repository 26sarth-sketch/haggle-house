// The closed door of each container, painted. Every kind opens its own way:
// garage and storage roll up, the shipping container swings open in two halves, the vault's wheel spins first.
import type { CSSProperties, ReactNode } from "react";
import { CONTAINERS, type ContainerKey } from "@/lib/game/containers";

export default function ContainerDoor({ type }: { type: ContainerKey }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={CONTAINERS[type].door} alt="" draggable={false} className="w-full h-full object-cover select-none" />;
}

export type DoorKind = "roll" | "swing" | "wheel";
export const doorKind = (type: ContainerKey): DoorKind => (type === "vault" ? "wheel" : type === "shipping" ? "swing" : "roll");

// `open` is how far open it is (0 shut, 1 wide open) and `turn` how far your finger has turned the vault wheel (0 to 1).
// `live` means a finger is on it right now, so it must follow without any delay. `shut` is the slam after SOLD.
export function MovingDoor({ type, w, h, open, turn, live, shut, children }: { type: ContainerKey; w: number; h: number; open: number; turn: number; live: boolean; shut: boolean; children?: ReactNode }) {
  const kind = doorKind(type), k = Math.max(w / 700, h / 522); // the paintings are 700 x 522 and cover the whole doorway
  const art: CSSProperties = { backgroundImage: `url(${CONTAINERS[type].door})`, backgroundSize: `${700 * k}px ${522 * k}px` };
  const ease = live ? "none" : shut ? "transform 0.22s cubic-bezier(0.6,0,1,0.6)" : `transform 0.6s cubic-bezier(0.5,0,0.4,1)${kind === "wheel" && open >= 1 ? " 0.4s" : ""}`;
  const shade = <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(10,5,2,0.6))" }} />;

  if (kind === "roll") {
    return (
      <div className="absolute inset-0" style={{ transform: `translateY(${-open * 102}%)`, transition: ease }}>
        <ContainerDoor type={type} />{shade}
        <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-b from-stone-600 to-stone-950" />
        <div aria-hidden className="absolute inset-x-0 top-full h-32 pointer-events-none transition-opacity duration-300" style={{ background: "linear-gradient(180deg, rgba(255,224,160,0.7), rgba(255,214,140,0.18) 55%, transparent)", opacity: open > 0 && open < 1 ? 1 : 0 }} />
        {children}
      </div>
    );
  }
  const swing = open * 102; // past 90 degrees you see the back of it, which is hidden
  const leaf = (side: -1 | 1, width: number, from: number) => (
    <div key={side} className="absolute inset-y-0 overflow-hidden" style={{ [side < 0 ? "left" : "right"]: 0, width, transform: `perspective(1500px) rotateY(${side * swing}deg)`, transformOrigin: side < 0 ? "left" : "right", backfaceVisibility: "hidden", transition: ease }}>
      <div className="absolute top-0 bottom-0" style={{ ...art, left: -from, width: w, backgroundPosition: `${(w - 700 * k) / 2}px ${(h - 522 * k) / 2}px` }}>{shade}</div>
      {kind === "wheel" && <i aria-hidden className="absolute rounded-full" style={{ ...art, width: 264 * k, height: 264 * k, left: w / 2 - 132 * k, top: h / 2 - 132 * k, backgroundPosition: `${-218 * k}px ${-129 * k}px`, transform: `rotate(${open >= 1 ? 360 : turn * 270}deg)`, transition: live ? "none" : "transform 0.5s cubic-bezier(0.4,0,0.3,1)" }} />}
    </div>
  );
  return (
    <div className="absolute inset-0">
      {kind === "wheel" ? leaf(1, w, 0) : [leaf(-1, w / 2, 0), leaf(1, w / 2, w / 2)]}
      <div className={`absolute inset-0 transition-opacity duration-200 ${open > 0.4 ? "opacity-0" : ""}`}>{children}</div>
    </div>
  );
}
