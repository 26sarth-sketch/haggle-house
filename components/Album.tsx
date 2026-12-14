"use client";
// The collection album: what you have found so far, and the perk each finished set gives.
import { ItemArt } from "./Art";
import { ALBUM_SIZE, SETS, setDone } from "@/lib/album";

export default function Album({ album }: { album: string[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-center text-[15px] font-semibold text-stone-200">{album.length} of {ALBUM_SIZE} found. Take an item from an auction, or buy a genuine one, to add it. Finished sets help you in every run.</p>
      {SETS.map((s) => {
        const done = setDone(s, album);
        return (
          <div key={s.key} className={`rounded-xl border p-2 ${done ? "border-amber-300 bg-amber-300/15" : "border-stone-600/60 bg-stone-950/50"}`}>
            <div className="flex items-baseline justify-between gap-2 px-0.5">
              <p className="font-display text-base text-white">{s.name}</p>
              <p className={`text-[13px] font-semibold ${done ? "text-emerald-300" : "text-stone-300"}`}>{done ? "✓ " : ""}{s.perk}</p>
            </div>
            <div className="grid grid-cols-4 gap-1.5 mt-1">
              {s.items.map((e) => {
                const have = album.includes(e);
                return (
                  <div key={e} role="img" aria-label={have ? "Found" : "Not found yet"} className={`rounded-lg h-14 flex items-center justify-center ${have ? "ticket" : "bg-stone-700"}`}>
                    <ItemArt emoji={e} className={`w-11 h-11 ${have ? "" : "brightness-0 opacity-60"}`} />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
