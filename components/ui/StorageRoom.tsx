// The inside of a container: a painted room lit by one bulb (scripts/build-art.py).
import type { ContainerKey } from "@/lib/game/containers";

export default function StorageRoom({ type }: { type: ContainerKey }) {
  return (
    <div aria-hidden className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/scenes/room-${type}.jpg`} alt="" draggable={false} className="w-full h-full object-fill select-none" />
      <div className="absolute inset-0 animate-flicker" style={{ background: `radial-gradient(ellipse at 50% 8%, rgba(255,196,110,0.4), transparent 55%)` }} />
    </div>
  );
}

// The pile of old furniture and boxes behind the loot (cut out of our own paintings by
// scripts/build-heaps.py). A wide room gets mirrored copies on both sides, so it's never cropped.
const HEAP = 600 / 290;
export function Heap({ type, width, height, bottom, faded }: { type: ContainerKey; width: number; height: number; bottom: number; faded?: boolean }) {
  const sides = width > height * HEAP + 4 ? [-1, 0, 1] : [0];
  return (
    <div aria-hidden className="absolute left-1/2 -translate-x-1/2 flex transition-opacity duration-700" style={{ bottom, height, opacity: faded ? 0.25 : 1 }}>
      {sides.map((n) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={n} src={`/scenes/heap-${type}.webp`} alt="" draggable={false} className="heap-shade max-w-none object-fill select-none -mx-px" style={{ width: height * HEAP, height, transform: n ? "scaleX(-1)" : undefined }} />
      ))}
    </div>
  );
}

// THE LAMP: a cone of warm light falls on the goods, and dust drifts through it. The clutter
// behind sits in shadow, so the things you can actually win are the brightest things in the room.
const MOTES = [[38, 30, 7], [52, 46, 9], [61, 22, 8], [45, 62, 11], [56, 70, 7.5], [33, 54, 10], [66, 50, 8.5], [49, 14, 12]];
export function RoomLight({ width, floor }: { width: number; floor: number }) {
  const cone = Math.min(width * 0.98, floor * 1.55);
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
      <i className="room-shade" />
      <i className="room-cone animate-flicker" style={{ left: width / 2 - cone / 2, width: cone, height: floor + 90 }} />
      <i className="room-pool" style={{ left: width / 2 - cone * 0.56, width: cone * 1.12, top: floor - 70, height: 150 }} />
      {MOTES.map(([x, y, secs], i) => <i key={i} className="mote" style={{ left: width / 2 + ((x - 50) / 100) * cone * 0.8, top: (y / 100) * floor, animationDuration: `${secs}s`, animationDelay: `${-i * 1.3}s` }} />)}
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
