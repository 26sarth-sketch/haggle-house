"use client";
// THE PAINTED WORLD behind every screen. The home screen shows the shop front in full;
// while you play, the place you're in sits softly out of focus so the game itself stands out.
import { useEffect, useRef } from "react";
import { ShopPainting } from "../Scenes";

export type Place = "front" | "yard" | "shop" | "night";
const PICTURE: Record<Exclude<Place, "front">, string> = { yard: "auction-yard", shop: "shop-interior", night: "night-street" };
// The light changes as the days go by: morning, afternoon, sunset, dusk, night.
const LIGHT = ["transparent", "rgba(255,190,90,0.10)", "rgba(214,92,30,0.28)", "rgba(88,40,90,0.42)", "rgba(16,20,58,0.58)"];

export default function Backdrop({ place, time, sharp, awning }: { place: Place; time: number; sharp: boolean; awning: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { // the picture leans a little towards your finger or mouse
    if (!sharp || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // never while playing: moving a blurred picture is slow on phones
    let raf = 0, want = 0, now = 0;
    const step = () => {
      now += (want - now) * 0.07;
      root.current?.style.setProperty("--px", now.toFixed(4));
      raf = Math.abs(want - now) > 0.004 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => { want = (e.clientX / window.innerWidth - 0.5) * 2; if (!raf) raf = requestAnimationFrame(step); };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, [sharp]);
  return (
    <div ref={root} aria-hidden className="absolute inset-0 overflow-hidden bg-stone-950">
      <div key={place} className={`absolute inset-0 backdrop-in ${sharp ? "" : "backdrop-soft"}`}>
        <div className="absolute inset-0 backdrop-lean">
          {place === "front" ? <ShopPainting awning={awning} fill /> : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/scenes/${PICTURE[place]}.jpg`} alt="" className="w-full h-full object-cover object-[50%_42%]" />
          )}
        </div>
      </div>
      <div className="absolute inset-0 mix-blend-multiply transition-colors duration-1000" style={{ background: LIGHT[Math.max(0, Math.min(4, time))] }} />
      {sharp && Array.from({ length: 9 }, (_, i) => <i key={i} className="mote" style={{ left: `${(i * 37 + 8) % 96}%`, top: `${40 + ((i * 23) % 45)}%`, animationDelay: `${-i * 1.7}s` }} />)}
      <div className="absolute inset-0" style={{ background: sharp ? "linear-gradient(180deg, rgba(15,9,6,0.5), transparent 22%, transparent 50%, rgba(15,9,6,0.92) 88%)" : "radial-gradient(ellipse at 50% 40%, rgba(15,9,6,0.12), rgba(15,9,6,0.68))" }} />
    </div>
  );
}
