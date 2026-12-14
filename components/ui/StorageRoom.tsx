// The inside of a container: a painted room lit by one bulb (scripts/build-art.py), packed with
// furniture and boxes cut out of our own paintings (scripts/build-heaps.py).
import type { ContainerKey } from "@/lib/game/containers";

export default function StorageRoom({ type, packed }: { type: ContainerKey; packed?: boolean }) {
  return (
    <div aria-hidden className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/scenes/room-${type}.jpg`} alt="" draggable={false} className="w-full h-full object-fill select-none" />
      {/* Drawn for a 600 x 290 room. Phones see the middle of it, laptops see the whole width. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {packed && <img src={`/scenes/heap-${type}.webp`} alt="" draggable={false} className="absolute left-1/2 bottom-0 -translate-x-1/2 h-full min-w-full w-auto max-w-none object-cover select-none" style={{ aspectRatio: "600 / 290" }} />}
      <div className="absolute inset-0 animate-flicker" style={{ background: `radial-gradient(ellipse at 50% 8%, rgba(255,196,110,${packed ? 0.2 : 0.4}), transparent 55%)` }} />
    </div>
  );
}

// Something shut: you can't tell what's inside unless you shine the flashlight on it.
// The kind of box is only for looks. It says nothing about what's in it.
const SEALED = [
  { src: "/scenes/chest.png", ratio: 0.84 }, { src: "/scenes/sealed-cardbox.webp", ratio: 0.54 }, { src: "/scenes/chest.png", ratio: 0.84 },
  { src: "/scenes/sealed-covered.webp", ratio: 0.9 }, { src: "/scenes/chest.png", ratio: 0.84 }, { src: "/scenes/sealed-cardbox.webp", ratio: 0.54 },
];
export function MysteryBox({ kind, lit, size = 70 }: { kind: number; lit?: boolean; size?: number }) {
  const k = SEALED[kind % SEALED.length];
  return (
    <span className="relative block" style={{ width: size, height: size * k.ratio }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={k.src} alt="" draggable={false} className="w-full h-full object-fill select-none" style={{ filter: lit ? "brightness(1.35) drop-shadow(0 0 8px #ffd27a)" : "drop-shadow(0 4px 4px rgba(0,0,0,0.55))" }} />
    </span>
  );
}
