// THE INSIDE OF A CONTAINER. The rooms are modelled and lit in real 3D (scripts/rooms3d), then saved as
// pictures, together with the exact spot and distance of every place something can stand. So each thing on
// screen has the right size for where it is: on the floor near you, or further back on a shelf.
import type { CSSProperties } from "react";
import type { ContainerKey } from "@/lib/game/containers";
import type { Canvas } from "./Screen";
import { GOODS } from "@/lib/goods";
import { itemFile, ItemArt } from "../Art";
import ROOMS from "@/lib/rooms.json";

interface Place { x: number; y: number; k: number; up?: number }
interface Sealed extends Place { box: number[]; hit: number[]; at: number }
interface Room { view: { side: number; up: number; down: number; door: number; front: number }; open: Place[]; shut: Sealed[]; sheet: number[] }

export interface Stage { type: ContainerKey; view: "tall" | "wide"; room: Room; z: number; x: number; y: number; floor: number }

// Fit the room to the screen: its front edge sits on `floor`, the doorway fills the width.
export function stageFor(c: Canvas, type: ContainerKey, floor: number): Stage {
  const view = c.tall ? "tall" : "wide", room = ROOMS[type][view] as unknown as Room, { door, front } = room.view;
  const z = c.tall ? Math.min((floor - 112) / (front + 40), c.W / (door + 14)) : Math.min((floor - 66) / front, (c.W - 60) / door);
  return { type, view, room, z, x: c.W / 2, y: floor - front * z, floor };
}

// Where everything goes. Small things get the table and the shelf, big things stand on the floor.
export function spotsFor(st: Stage, front: { i: number; emoji: string }[], back: number[]) {
  const spots: Record<number, Place & { n: number }> = {};
  const picked = st.room.open.slice(0, Math.max(1, front.length)).map((p, n) => ({ ...p, n })), size = (e: string) => goodsOf(e).m;
  const order = [...front].sort((a, b) => size(a.emoji) - size(b.emoji)), seats = [...picked].sort((a, b) => (b.up ?? 0) - (a.up ?? 0) || a.n - b.n);
  order.forEach((f, k) => { spots[f.i] = seats[k % seats.length]; });
  back.forEach((i, k) => { const n = k % st.room.shut.length; spots[i] = { ...st.room.shut[n], n }; });
  return spots;
}

export default function StorageRoom({ stage: st }: { stage: Stage }) {
  const { side, up, down } = st.room.view;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/scenes/room-${st.type}-${st.view}.webp`} alt="" aria-hidden draggable={false} className="absolute max-w-none select-none" style={{ left: st.x - side * st.z, top: st.y - up * st.z, width: side * 2 * st.z, height: (up + down) * st.z }} />
  );
}

// The bulb flickers a little and dust drifts through the light.
const MOTES = [[38, 30, 7], [52, 46, 9], [61, 22, 8], [45, 62, 11], [56, 70, 7.5], [33, 54, 10], [66, 50, 8.5], [49, 14, 12]];
export function RoomLight({ stage: st }: { stage: Stage }) {
  const w = st.room.view.door * st.z;
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
      <i className="room-glow animate-flicker" style={{ left: st.x - w * 0.42, width: w * 0.84, top: st.y - w * 0.42 - 60, height: w * 0.84 }} />
      {MOTES.map(([x, y, secs], i) => <i key={i} className="mote" style={{ left: st.x + ((x - 50) / 100) * w * 0.9, top: (y / 100) * st.floor, animationDuration: `${secs}s`, animationDelay: `${-i * 1.3}s` }} />)}
    </div>
  );
}

const goodsOf = (emoji: string) => GOODS[itemFile(emoji)?.slice(7, -4) ?? ""] ?? { m: 0.6, b: [0, 0, 256, 256], foot: [0.1, 0.9] };
export function goodsSize(emoji: string, perMetre: number) { const { m, b } = goodsOf(emoji), k = (m * perMetre) / Math.max(b[2], b[3]); return { w: b[2] * k, h: b[3] * k, k }; }

// One thing, cut to its own outline so it really stands on the floor, with the shadow it throws.
export function Thing({ emoji, perMetre, shadow = true, className = "", style }: { emoji: string; perMetre: number; shadow?: boolean; className?: string; style?: CSSProperties }) {
  const { b, foot } = goodsOf(emoji), { w, h, k } = goodsSize(emoji, perMetre), l = foot[0] * w, f = Math.max(0.24 * w, (foot[1] - foot[0]) * w);
  return (
    <span className="relative block" style={{ width: w, height: h }}>
      {shadow && <><i aria-hidden className="floor-shadow" style={{ left: l - f * 0.04, width: f * 1.4 + h * 0.18, height: Math.max(9, f * 0.34), bottom: -f * 0.07 }} /><i aria-hidden className="touch-shadow" style={{ left: l - f * 0.05, width: f * 1.1, height: Math.max(5, f * 0.15), bottom: -Math.max(2, f * 0.05) }} /></>}
      <span className={`block absolute inset-0 origin-bottom ${className}`} style={style}>
        <ItemArt emoji={emoji} className="absolute max-w-none !drop-shadow-none" style={{ left: -b[0] * k, top: -b[1] * k, width: 256 * k, height: 256 * k, fontSize: h * 0.8 }} />
      </span>
    </span>
  );
}

// Something shut, cut out of the 3D room together with its own shadow. You can't tell what's inside unless
// you shine the flashlight on it, and the kind of box says nothing about what's in it.
export function SealedBox({ stage: st, n, lit }: { stage: Stage; n: number; lit?: boolean }) {
  const s = st.room.shut[n], [x, y, w, h] = s.box, z = st.z;
  return (
    <span aria-hidden className="absolute block" style={{ left: (x - s.hit[0]) * z, top: (y - s.hit[1]) * z, width: w * z, height: h * z, filter: lit ? "brightness(1.4) saturate(1.1)" : undefined, backgroundImage: `url(/scenes/boxes-${st.type}-${st.view}.webp)`, backgroundSize: `${st.room.sheet[0] * z}px ${st.room.sheet[1] * z}px`, backgroundPosition: `${-s.at * z}px 0` }} />
  );
}
