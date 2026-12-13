"use client";
// SHARE CARDS: a tall picture drawn on this phone (nothing is uploaded), plus a line of text to go with it.
// Nothing is sent until the player picks an app in their own share menu.
import { useEffect, useState } from "react";
import { itemFile } from "../Art";
import { RARITY_LABEL, rarityFor } from "@/lib/rarity";
import { sfx } from "@/lib/sound";
import { Overlay, Panel } from "./Popup";

export interface ShareData {
  kicker: string; // small line at the top
  headline: string; // the number or result, drawn huge
  good: boolean;
  caption: string;
  item?: { emoji: string; name: string; value: number };
  marks?: string[]; // coloured squares (daily crate)
  icon?: string; // shown big when there is no item
  player?: string;
  text: string; // what gets pasted next to the picture
}

const W = 1080, H = 1350, INK = "#1a0f08";
const GLOW: Record<string, string> = { common: "214,195,165", rare: "127,179,200", epic: "180,138,208", legendary: "255,196,96" };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
}

async function draw(d: ShareData): Promise<Blob> {
  const lilita = getComputedStyle(document.documentElement).getPropertyValue("--font-sign").trim() || "sans-serif";
  const font = (px: number) => `${px}px "HH Icons", ${lilita}`;
  await Promise.all([document.fonts.load(font(80), "Haggle 0123"), document.fonts.load(`80px "HH Icons"`, "💰🔨🏆" + (d.icon ?? ""))]).catch(() => {});
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  // The painted street at night or in the evening, with a glow in the rarity's colour
  const scene = await loadImage(`/scenes/${d.good ? "shop-front" : "night-street"}.jpg`).catch(() => null);
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  if (scene) { g.filter = "blur(5px)"; g.drawImage(scene, -20, -330, W + 40, ((W + 40) * scene.height) / scene.width); g.filter = "none"; }
  const shade = g.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, "rgba(15,9,6,0.72)"); shade.addColorStop(0.4, "rgba(15,9,6,0.35)"); shade.addColorStop(1, "rgba(15,9,6,0.95)");
  g.fillStyle = shade; g.fillRect(0, 0, W, H);
  const rgb = d.item ? GLOW[rarityFor(d.item.value)] : d.good ? GLOW.legendary : GLOW.common;

  // Outlined text that shrinks to fit the width
  const text = (s: string, y: number, px: number, fill: string, stroke = px / 12) => {
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.font = font(px);
    const w = g.measureText(s).width; if (w > W - 130) g.font = font(px = (px * (W - 130)) / w);
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = stroke;
    if (stroke) { g.strokeText(s, W / 2, y + px * 0.07); g.strokeText(s, W / 2, y); }
    g.fillStyle = fill; g.fillText(s, W / 2, y);
  };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, line = 12) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = line; g.stroke(); };

  text("Haggle House", 125, 124, "#f9d88a");
  text(d.kicker, 235, 52, "#fdf3dc");
  const glow = g.createRadialGradient(W / 2, 560, 30, W / 2, 560, 330); glow.addColorStop(0, `rgba(${rgb},0.85)`); glow.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = glow; g.fillRect(150, 230, 780, 660);
  const file = d.item && itemFile(d.item.emoji);
  const pic = file ? await loadImage(file).catch(() => null) : null;
  if (pic) {
    const k = Math.min(440 / pic.width, 440 / pic.height);
    g.save(); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 24; g.shadowOffsetY = 20;
    g.drawImage(pic, W / 2 - (pic.width * k) / 2, 545 - (pic.height * k) / 2, pic.width * k, pic.height * k); g.restore();
  } else text(d.icon ?? "💰", 545, 340, INK, 0);

  if (d.marks?.length) {
    const n = Math.min(10, d.marks.length), size = Math.min(84, 800 / n - 14), x0 = W / 2 - (n * (size + 14) - 14) / 2;
    d.marks.slice(-n).forEach((m, i) => box(x0 + i * (size + 14), 790, size, size, 16, m, 8));
  } else if (d.item) {
    const r = RARITY_LABEL[rarityFor(d.item.value)].text;
    text(r, 775, 54, rarityFor(d.item.value) === "legendary" ? "#f9d88a" : "#fdf3dc");
    text(d.item.name, 845, 58, "#fdf3dc");
  }
  box(70, 915, W - 140, 270, 26, "rgba(15,9,6,0.82)", 0);
  text(d.headline, 1020, 150, d.good ? "#f9d88a" : "#f2a08c", 0);
  text(d.caption, 1130, 48, "#fdf3dc", 0);
  text(`${d.player ? `${d.player} · ` : ""}${window.location.host}`, 1265, 44, "#fdf3dc");
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("no picture"))), "image/png"));
}

export default function ShareCard({ data, onClose }: { data: ShareData; onClose: () => void }) {
  const [pic, setPic] = useState<{ url: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    let url = "", gone = false;
    draw(data).then((b) => {
      if (gone) return;
      url = URL.createObjectURL(b);
      setPic({ url, file: new File([b], "haggle-house.png", { type: "image/png" }) });
    }).catch(() => setNote("Couldn't draw the picture, but you can still copy the text."));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [data]);
  const canShare = !!pic && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [pic.file] });

  async function share() {
    if (!pic) return;
    sfx.tap();
    try { await navigator.share({ files: [pic.file], text: data.text }); } catch { /* they closed the share menu */ }
  }
  async function copy() {
    sfx.tap();
    try { await navigator.clipboard.writeText(data.text); setNote("✅ Copied! Paste it anywhere."); } catch { setNote("Copying is blocked here. Select the text above instead."); }
  }
  return (
    <Overlay>
      <Panel title="Share it">
        <div className="mx-auto w-[min(62vw,250px)] wide:w-[180px] aspect-[4/5] rounded-2xl border border-stone-950/80 overflow-hidden bg-stone-800 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {pic ? <img src={pic.url} alt={`${data.kicker}: ${data.headline}. ${data.caption}`} className="w-full h-full animate-pop" /> : <span className="text-5xl animate-bob">📸</span>}
        </div>
        <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[13px] font-bold text-white whitespace-pre-line break-words select-text">{data.text}</p>
        {note && <p role="status" className="mt-2 text-center text-sm font-black text-lime-300">{note}</p>}
      </Panel>
      <div className="grid grid-cols-2 gap-2 mt-3">
        {canShare && <button className="btn-primary col-span-2" onClick={share}>Share</button>}
        <button className="btn-go" onClick={copy}>Copy text</button>
        {pic ? <a className="btn-go text-center" href={pic.url} download="haggle-house.png" onClick={() => sfx.tap()}>Save picture</a> : <button className="btn-go" disabled>Save picture</button>}
        <button className="btn-secondary col-span-2" onClick={() => { sfx.tap(); onClose(); }}>Close</button>
      </div>
    </Overlay>
  );
}
