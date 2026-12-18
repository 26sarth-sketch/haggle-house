"use client";
// PACING: every timing in the auction lives here, so the game's rhythm is controlled in one place.
// The auction pushes "beats" (a rival thinking, a rival talking, an action) into one queue.
// The queue plays them one at a time, so only one speech bubble is ever on screen and the
// bidding clock never runs while someone is still talking.
import { useCallback, useEffect, useRef, useState } from "react";

export type Speed = "chill" | "normal" | "fast";
export const SPEEDS: Record<Speed, { label: string; icon: string; mult: number }> = {
  chill: { label: "Chill", icon: "🐢", mult: 1.35 },
  normal: { label: "Normal", icon: "🚶", mult: 1 },
  fast: { label: "Fast", icon: "⚡", mult: 0.7 },
};
export const SPEED_ORDER: Speed[] = ["chill", "normal", "fast"];
export const DEFAULT_SPEED: Speed = "normal";

export function loadSpeed(): Speed {
  if (typeof window === "undefined") return DEFAULT_SPEED;
  const s = localStorage.getItem("hh_speed") as Speed | null;
  return s && s in SPEEDS ? s : DEFAULT_SPEED;
}
export function saveSpeed(s: Speed) {
  if (typeof window !== "undefined") localStorage.setItem("hh_speed", s);
}

// All timings at Normal speed, in milliseconds. The speed setting scales them.
export const TIMING = {
  inspect: 4000, // look around the container before bidding (the Go button skips it)
  round: 6500, // the bidding clock while a rival leads: time to decide whether to bid again
  roundLeading: 4600, // the clock while YOU lead: nobody needs time to think, so the hammer comes sooner
  level1Extra: 2000, // Level 1 only: two more seconds to bid while new players learn the paddle
  goingOnce: 3600, // "Going once…" when this much time is left (at Normal)
  goingTwice: 1800,
  readMin: 900, // a speech bubble stays up at least this long…
  readPerChar: 25, // …plus this much per letter (the lines are short)
  playerBubble: 450, // your paddle flying to the sign
  rivalPaddle: 900, // a rival's paddle going up with the price on it: long enough to read
  beforeWar: 400, // pause after "Bidding starts!"
  revealItem: 300, // a rival's container empties itself one item at a time
};

// How long each rival "thinks" before acting (ms at Normal speed). It shows their personality:
// Rose snaps, Hank agonises.
const THINK: Record<string, [number, number]> = {
  // Testers first found the rivals too fast to follow, then the whole auction too long:
  // these sit in between (a rival answers in about 1.5 seconds, paddle included).
  rose: [500, 800],
  vinnie: [600, 950],
  hank: [800, 1200],
  tiffany: [550, 850],
  cordelia: [650, 1000],
};

export const scale = (ms: number, speed: Speed) => Math.round(ms * SPEEDS[speed].mult);
export function thinkMs(who: string, speed: Speed) {
  const [a, b] = THINK[who] ?? [600, 950];
  return Math.max(400, scale(a + Math.random() * (b - a), speed));
}
// Long enough to read a few words.
export function readMs(text: string, speed: Speed) {
  return Math.max(TIMING.readMin, scale(TIMING.readMin + TIMING.readPerChar * text.length, speed));
}

export type Beat =
  | { kind: "think"; who: string } // "Vinnie is thinking…"
  | { kind: "say"; who: string; text: string; amount?: number; hold?: number } // one speech bubble
  | { kind: "do"; run: () => void } // change the game (price, phase, clock)
  | { kind: "wait"; ms: number }; // a pause (scaled by speed)

export interface OnStage { who: string; text?: string; amount?: number; thinking?: boolean; id: number }

// The event queue. `stage` is what's on screen right now (one bubble or one thinking indicator);
// `busy` is true while beats are still playing.
export function useBeats(speed: Speed) {
  const queue = useRef<Beat[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);
  const speedRef = useRef(speed);
  const nextId = useRef(0);
  const [stage, setStage] = useState<OnStage | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { speedRef.current = speed; }, [speed]);

  const step = useCallback(function play() {
    const b = queue.current.shift();
    if (!b) {
      // Done. The last speech bubble stays visible (it no longer blocks anything).
      running.current = false; timer.current = null;
      setStage((s) => (s?.thinking ? null : s));
      setBusy(false);
      return;
    }
    const sp = speedRef.current;
    if (b.kind === "do") { b.run(); play(); return; }
    let ms = 0;
    if (b.kind === "wait") ms = scale(b.ms, sp);
    if (b.kind === "think") { setStage({ who: b.who, thinking: true, id: ++nextId.current }); ms = thinkMs(b.who, sp); }
    if (b.kind === "say") { setStage({ who: b.who, text: b.text, amount: b.amount, id: ++nextId.current }); ms = b.hold ?? readMs(b.text, sp); }
    timer.current = setTimeout(play, ms);
  }, []);

  const push = useCallback((...beats: Beat[]) => {
    queue.current.push(...beats);
    if (!running.current) { running.current = true; setBusy(true); step(); }
  }, [step]);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null; queue.current = []; running.current = false;
    setStage(null); setBusy(false);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { stage, busy, push, clear };
}
