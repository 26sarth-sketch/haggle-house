// The inside of a container: a painted room lit by one bulb (made by scripts/build-art.py).
import type { ContainerKey } from "@/lib/game/containers";

export default function StorageRoom({ type }: { type: ContainerKey }) {
  return (
    <div aria-hidden className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/scenes/room-${type}.jpg`} alt="" draggable={false} className="w-full h-full object-fill select-none" />
      <div className="absolute inset-0 animate-flicker" style={{ background: "radial-gradient(ellipse at 50% 8%, rgba(255,196,110,0.4), transparent 55%)" }} />
    </div>
  );
}

// A locked chest: you can't see inside unless you shine the flashlight on it.
export function MysteryChest({ lit, label, size = 70 }: { lit?: boolean; label?: string; size?: number }) {
  return (
    <span className="relative block" style={{ width: size, height: size * 0.83 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/scenes/chest.png" alt="" draggable={false} className="w-full h-full object-contain object-bottom select-none" style={{ filter: lit ? "brightness(1.35) drop-shadow(0 0 8px #ffd27a)" : "brightness(0.95)" }} />
      {label && <span className="absolute left-[38%] top-[64%] -translate-x-1/2 -translate-y-1/2 font-display text-2xl text-amber-200 drop-shadow-[0_2px_3px_#000]">{label}</span>}
    </span>
  );
}
