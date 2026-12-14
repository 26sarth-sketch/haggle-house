// THE COLLECTION: every genuine thing you take to your shop goes into your album for good (saved on this phone).
// Finish a set and you start every future run with its perk.
import type { PowerKey } from "@/components/Powers";

export interface AlbumSet { key: string; name: string; items: string[]; perk: string; cash?: number; power?: PowerKey }
export const SETS: AlbumSet[] = [
  { key: "jewels", name: "The jewel box", items: ["⌚", "⏱️", "💍", "📿"], perk: "+1 X-Ray every run", power: "xray" },
  { key: "music", name: "Sounds and stories", items: ["🎸", "📻", "💿", "📚"], perk: "+1 Charm every run", power: "charm" },
  { key: "play", name: "The games room", items: ["⚽", "🏏", "👟", "🎮"], perk: "+1 Flashlight every run", power: "flash" },
  { key: "captain", name: "The captain's cabin", items: ["🔭", "🪙", "🗡️", "🖼️"], perk: "+1 Freeze every run", power: "freeze" },
  { key: "parlour", name: "The grand parlour", items: ["🏺", "🫖", "📷", "⌨️"], perk: "+200 starting cash", cash: 200 },
  { key: "treasure", name: "Lost treasures", items: ["🦴", "👑"], perk: "+500 starting cash", cash: 500 },
];
export const ALBUM_SIZE = SETS.reduce((n, s) => n + s.items.length, 0);
const ALL = new Set(SETS.flatMap((s) => s.items));

export function loadAlbum(): string[] {
  try { const a = JSON.parse(localStorage.getItem("hh_album") ?? "[]"); return Array.isArray(a) ? a.filter((e) => ALL.has(e)) : []; } catch { return []; }
}
export const setDone = (s: AlbumSet, album: string[]) => s.items.every((e) => album.includes(e));

// Adds finds to the album. Says what was new and which sets that finished.
export function collect(found: string[]): { album: string[]; fresh: string[]; finished: AlbumSet[] } {
  const old = loadAlbum();
  const fresh = [...new Set(found)].filter((e) => ALL.has(e) && !old.includes(e));
  const album = [...old, ...fresh];
  if (fresh.length) try { localStorage.setItem("hh_album", JSON.stringify(album)); } catch { /* storage blocked: play on */ }
  return { album, fresh, finished: SETS.filter((s) => setDone(s, album) && !setDone(s, old)) };
}
export const albumPerks = (album: string[]) => SETS.filter((s) => setDone(s, album));
