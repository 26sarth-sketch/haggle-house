"use client";
// THE FRONT DOOR: the shop, three regulars you can poke, and one big Play button.
// Anything you only need now and then (speed, sound, rules) sits behind a small round button.
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion, MotionConfig } from "motion/react";
import Face from "./Face";
import Screen, { type Canvas } from "./ui/Screen";
import { Round } from "./ui/Fx";
import { Overlay, Panel } from "./ui/Popup";
import { ALBUM_SIZE } from "@/lib/album";
import { LEVELS, levelFor, levelProgress, nextLevel } from "@/lib/levels";
import { SPEEDS, SPEED_ORDER, type Speed } from "@/lib/pacing";
import { dailyNumber, untilNextDaily, type DailySave } from "@/lib/progress";
import { sfx } from "@/lib/sound";
import { buzz } from "@/lib/haptics";

const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
const CAST = [
  { k: "rose", says: ["Hands off, dear!", "I bid on everything.", "Got any teapots?"] },
  { k: "hank", says: ["Best price, partner?", "Cash only!", "That's a bargain!"] },
  { k: "vinnie", says: ["Nice watch. Mine?", "It's real. Trust me.", "You didn't see me."] },
];
// True only in the browser, because a full-screen scene has to measure the screen first.
const useBrowser = () => useSyncExternalStore(() => () => {}, () => true, () => false);

export default function Home({ xp, player, setPlayer, best, daily, found, error, muted, onMute, music, onMusic, speed, onSpeed, onStart, onDaily, onTutorial, onMenu }: {
  xp: number; player: string; setPlayer: (s: string) => void; best: number; daily: DailySave; found: number; error: string; muted: boolean; onMute: () => void; music: boolean; onMusic: () => void; speed: Speed; onSpeed: (s: Speed) => void;
  onStart: () => void; onDaily: () => void; onTutorial: () => void; onMenu: (m: "board" | "styles" | "album" | "rate") => void;
}) {
  const ready = useBrowser();
  const [open, setOpen] = useState<"level" | "settings" | "rules" | null>(null);
  const [poke, setPoke] = useState<{ i: number; n: number } | null>(null);
  if (!ready) return <h1 className="logo text-center mt-14 !text-[82px]">Haggle<br />House</h1>;
  const level = levelFor(xp);
  const shownName = player === "Shop owner" ? "" : player;
  const tiles =[["💎", `${found}/${ALBUM_SIZE}`, "My collection", () => onMenu("album")], ["🎓", "Rules", "Rules and controls", () => { sfx.tap(); setOpen("rules"); }], ["🏆", best > 0 ? fmt(best) : "Top runs", "Top runs", () => onMenu("board")], ["🎨", "Style", "My style", () => onMenu("styles")], ["💬", "Feedback", "Give feedback", () => onMenu("rate")]] as const;

  return (
    <MotionConfig reducedMotion="user">
      <Screen label="Haggle House" className="!bg-transparent">
        {(c) => {
          const bar = c.H - 256 - c.bottom, logo = c.tall ? 82 : 88, under = c.tall ? 214 + c.top + (c.H - 660) * 0.1 : 0;
          const side = Math.min(360, c.W * 0.42);
          const size = c.tall ? Math.min(250, bar - under - 4) : Math.min(230, c.H - 240, (c.W - side - c.left - c.right - 50) / 2.28), gap = size * (c.tall ? 0.66 : 0.62), mid = c.tall ? c.W / 2 : 22 + c.left + size / 2 + gap;
          return (
            <>
              {!c.tall && <div className="absolute inset-y-0 right-0" style={{ width: side + 130, background: "linear-gradient(90deg, transparent, rgba(15,9,6,0.86) 42%)" }} />}
              <h1 className="logo absolute text-center animate-pop" style={c.tall ? { left: 0, width: c.W, top: 60 + c.top + (c.H - 660) * 0.06, fontSize: logo } : { left: 24 + c.left, top: 26 + c.top, fontSize: logo, textAlign: "left" }}>Haggle<br />House</h1>

              {/* The regulars. Poke them. */}
              {CAST.map((p, i) => (
                <div key={p.k} className="absolute" style={{ left: mid + (i - 1) * gap - (i === 1 ? size * 1.12 : size) / 2, top: (c.tall ? bar + 6 : c.H + 4) - (i === 1 ? size * 1.12 : size), zIndex: i === 1 ? 12 : 11 }}>
                  <motion.button type="button" aria-label={`Say hello to ${p.k}`} className="block" initial={{ y: 260 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 130, damping: 14, delay: 0.1 + i * 0.12 }} onClick={() => { sfx.knock(); buzz("tap"); setPoke({ i, n: (poke?.n ?? 0) + 1 }); }}>
                    <span key={poke?.i === i ? poke.n : "still"} className={`block ${poke?.i === i ? "hop" : ""}`}><span className="block breathe" style={{ animationDelay: `${i * -0.9}s` }}><Face k={p.k} mood="neutral" badged={false} size={i === 1 ? size * 1.12 : size} /></span></span>
                  </motion.button>
                  {poke?.i === i && <p key={poke.n} className="bubble absolute w-max left-1/2 !text-[20px] poke-say" style={{ bottom: "92%", translate: i === 0 ? "-30% 0" : i === 2 ? "-70% 0" : "-50% 0" }}>{p.says[poke.n % p.says.length]}</p>}
                </div>
              ))}

              {/* Corners */}
              <button type="button" aria-label={`Your shop: level ${level.level}, ${level.title}`} onClick={() => { sfx.tap(); setOpen("level"); }} className="absolute z-30 flex items-center" style={c.tall ? { left: 10 + c.left, top: 8 + c.top } : { right: 112 + c.right, top: 8 + c.top }}>
                <span className="level-ring" style={{ background: `conic-gradient(#f7cf6d ${levelProgress(xp) * 360}deg, rgba(15,9,6,0.85) 0)` }}><span>{level.emoji}</span></span>
                <span className="level-tag">{level.level}</span>
              </button>
              <div className="absolute z-30 flex gap-2" style={{ right: 10 + c.right, top: 10 + c.top }}>
                <Round icon={muted ? "🔇" : "🔊"} label={muted ? "Sound on" : "Mute"} tone="dark" size={44} onClick={onMute} />
                <Round icon="🔧" label="Settings and rules" tone="dark" size={44} onClick={() => { sfx.tap(); setOpen("settings"); }} />
              </div>

              {/* The counter, with everything you can press on it */}
              {c.tall && <div aria-hidden className="absolute inset-x-0 bottom-0 z-20 counter-top" style={{ top: bar }} />}
              <div className="absolute z-30" style={c.tall ? { left: 0, width: c.W, top: bar } : { right: 18 + c.right, width: side, top: Math.max(70, (c.H - 380) / 2 + 34) }}>
                <div className="flex justify-center" style={{ marginTop: c.tall ? -12 : 0 }}>
                  {/* Looks like a box you can type in (a pencil and a glow while empty), so nobody mistakes it for a sign. */}
                  <label className="namefield"><span aria-hidden>✏️</span>
                    <input className={`nameplate ${shownName ? "" : "empty"}`} placeholder="Type your name here" value={shownName} maxLength={24} onChange={(e) => setPlayer(e.target.value)} aria-label="Your name" autoComplete="nickname" enterKeyHint="go" onKeyDown={(e) => { if (e.key === "Enter") { e.currentTarget.blur(); onStart(); } }} />
                  </label>
                </div>
                {error && <p className="on-scene text-center !text-rose-300 text-[15px] mt-1">{error}</p>}
                <div className="flex items-center gap-3" style={{ padding: c.tall ? "10px 14px 0" : "16px 0 0" }}>
                  <button type="button" className="play shine" onClick={onStart}>Play</button>
                  <Chest daily={daily} onOpen={onDaily} />
                </div>
                <div className="flex justify-around" style={{ padding: c.tall ? "12px 12px 0" : "24px 0 0" }}>
                  {tiles.map(([icon, word, label, go]) => <span key={label} className="relative flex flex-col items-center w-[74px]"><Round icon={icon} label={label} tone="cream" size={56} onClick={() => { sfx.tap(); go(); }} /><span aria-hidden className="badge-word !text-[16px] mt-2">{word}</span></span>)}
                </div>
              </div>
              <Small c={c} />
            </>
          );
        }}
      </Screen>

      {open === "level" && <Overlay><Panel title={`Your shop: ${level.title}`}><Levels xp={xp} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setOpen(null); }}>Close</button></Overlay>}
      {/* The handbook asks for the rules and controls on the welcome screen: one tap on "Rules". */}
      {open === "rules" && (
        <Overlay>
          <Panel title="How to play"><Rules /></Panel>
          <button className="btn-secondary font-display text-lg mt-3" onClick={() => { setOpen(null); onTutorial(); }}>Try the practice round</button>
          <button className="btn-go mt-3" onClick={() => { sfx.tap(); setOpen(null); }}>Got it</button>
        </Overlay>
      )}
      {open === "settings" && (
        <Overlay>
          <Panel title="Settings">
            <div className="flex justify-center gap-8 pb-2">
              {([[muted ? "🔇" : "🔊", muted ? "Sound off" : "Sound on", !muted, onMute], ["🎵", music ? "Music on" : "Music off", music, onMusic]] as const).map(([icon, label, on, go]) => <span key={icon} className="flex flex-col items-center gap-2"><Round icon={icon} label={label} tone={on ? "gold" : "dark"} size={62} onClick={go} /><span className="font-display text-base">{label}</span></span>)}
            </div>
            <div className="flex justify-center gap-5 border-t border-amber-300/20 pt-3" role="radiogroup" aria-label="Game speed">
              {SPEED_ORDER.map((s) => <span key={s} className="flex flex-col items-center gap-2"><Round icon={SPEEDS[s].icon} label={`${SPEEDS[s].label} speed`} tone={speed === s ? "gold" : "dark"} size={62} onClick={() => { sfx.tap(); onSpeed(s); }} /><span className={`font-display text-base ${speed === s ? "text-yellow-200" : "text-stone-300"}`}>{SPEEDS[s].label}</span></span>)}
            </div>
          </Panel>
          <div className="mt-3"><Panel title="Rules"><Rules /></Panel></div>
          <button className="btn-go mt-3" onClick={() => { sfx.tap(); setOpen(null); }}>Close</button>
        </Overlay>
      )}
    </MotionConfig>
  );
}

const Small = ({ c }: { c: Canvas }) => <p className="absolute z-30 text-center text-[13px] font-semibold text-stone-300" style={c.tall ? { left: 0, width: c.W, bottom: 4 + c.bottom } : { right: 18 + c.right, width: Math.min(360, c.W * 0.42), bottom: 8 + c.bottom }}>Pretend coins only. No real money.</p>;

// Today's crate: one go, the same for everyone. It shakes until you've opened it.
function Chest({ daily, onOpen }: { daily: DailySave; onOpen: () => void }) {
  const [info, setInfo] = useState({ num: dailyNumber(), left: untilNextDaily() });
  useEffect(() => { const t = setInterval(() => setInfo({ num: dailyNumber(), left: untilNextDaily() }), 20_000); return () => clearInterval(t); }, []);
  const done = daily.last?.num === info.num, live = daily.streak > 0 && !!daily.last && daily.last.num >= info.num - 1;
  return (
    <button type="button" onClick={onOpen} aria-label={done ? `Daily crate done. Next one in ${info.left}` : "Open today's daily crate"} className="relative shrink-0 flex flex-col items-center w-[104px]">
      {!done && <span aria-hidden className="absolute left-1/2 top-[38px] w-[130px] h-[130px] -ml-[65px] -mt-[65px] rounded-full" style={{ background: "radial-gradient(circle, rgba(255,214,110,0.75), transparent 65%)" }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/scenes/chest.png" alt="" draggable={false} className={`relative w-[98px] h-[76px] object-contain ${done ? "brightness-75" : "thing-ready"}`} />
      {live && <span className="combo !absolute -right-1 -top-3 !h-8 !px-2 !text-[17px]">🔥{daily.streak}</span>}
      {done && <span className="absolute right-1 top-8 text-[30px]">✅</span>}
      <span className="badge-word !text-[17px] relative">{done ? info.left : "Daily"}</span>
    </button>
  );
}

// Every level of shop you can reach, lit up as you get there.
function Levels({ xp }: { xp: number }) {
  const cur = levelFor(xp), next = nextLevel(xp);
  return (
    <div className="flex flex-col gap-2">
      {LEVELS.map((l) => (
        <div key={l.level} className={`flex items-center gap-3 ${l.level <= cur.level ? "" : "opacity-45"}`}>
          <span className={`w-14 h-14 rounded-full flex items-center justify-center text-[32px] border-[3px] border-stone-950 ${l.level === cur.level ? "bg-amber-300" : "bg-stone-700"}`}>{l.emoji}</span>
          <span className="flex-1"><span className="block font-display text-lg leading-tight">{l.title}</span><span className="block text-[14px] font-semibold text-amber-100">{l.startBonus ? `💰 +${fmt(l.startBonus)} to start with` : "A humble start"}</span></span>
          <span className="font-display text-base">{l.level <= cur.level ? "✅" : `${fmt(l.xp)} XP`}</span>
        </div>
      ))}
      <div className="h-4 rounded-full bg-black/50 mt-1 overflow-hidden"><div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.round(levelProgress(xp) * 100)}%` }} /></div>
      <p className="text-center text-[14px] font-semibold text-stone-200">{next ? `${fmt(next.xp - xp)} XP to ${next.title}. Every game earns XP.` : "You've reached the top!"}</p>
    </div>
  );
}

function Rules() {
  return (
    <ul className="flex flex-col gap-2 text-[15px] font-semibold leading-snug">
      {[["🏁", "Three levels. End with more coins than you started with."], ["📈", "Each level is harder, because the AI Market Master raises the difficulty."], ["🔨", "Auctions: tap your paddle to bid, or push it up to bid bigger."], ["🚐", "Three finds per level fit in your van. The yard buys the rest for 70%."], ["🔍", "Shop: tap an item to look for signs of a fake."], ["🤝", "Drag along the rope to set your price, then tap your coins (or push them across) to offer."], ["🚪", "Swipe a customer away to say no."], ["❤️", "Buy three fakes and the shop closes."], ["🔥", "Good deals in a row are worth up to three times the stars."], ["⭐", "Score = profit + stars. Every game also earns XP for a better shop."]].map(([i, t]) => <li key={t} className="flex items-center gap-3"><span className="text-[28px] leading-none">{i}</span><span>{t}</span></li>)}
    </ul>
  );
}

// Asked when someone taps Play without a name, so every player (and every tester record) has one.
export function AskName({ onDone, onClose }: { onDone: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const go = () => {
    const n = name.trim().slice(0, 24);
    if (!n) { setErr("Type a name or a nickname first."); return; }
    onDone(n);
  };
  return (
    <Overlay>
      <form className="ticket p-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <p className="font-display text-[24px] text-stone-900 text-center leading-tight">What&apos;s your name?</p>
        <p className="text-center text-stone-700 text-[15px] leading-snug -mt-1">You need a name to play. It goes on your shop sign and the Top runs board, and a nickname is fine.</p>
        <label className="namefield !w-full"><span aria-hidden>✏️</span>
          <input autoFocus className="nameplate" placeholder="Type your name here" aria-label="Your name" maxLength={24} value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} autoComplete="nickname" enterKeyHint="go" />
        </label>
        {err && <p className="text-rose-600 text-sm text-center font-semibold">{err}</p>}
        <button type="submit" className="btn-go font-display !text-2xl">Play</button>
      </form>
      <button type="button" className="btn-secondary font-display text-lg mt-3" onClick={onClose}>Back</button>
    </Overlay>
  );
}
