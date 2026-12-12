// SOUND EFFECTS: made in the browser with the Web Audio API (no sound files needed).
let ctx: AudioContext | null = null;
let muted = false;

export function loadMuted() {
  if (typeof window !== "undefined") muted = localStorage.getItem("hh_muted") === "1";
  return muted;
}
export function setMuted(m: boolean) {
  muted = m;
  if (typeof window !== "undefined") localStorage.setItem("hh_muted", m ? "1" : "0");
}

function audio() {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.2, delay = 0, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.3, delay = 0, lowpass = 800) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = lowpass;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  tap: () => tone(660, 0.05, "square", 0.05),
  coin: () => { tone(988, 0.08, "square", 0.08); tone(1319, 0.25, "square", 0.08, 0.08); },
  register: () => { noise(0.08, 0.2, 0, 3000); tone(1568, 0.12, "triangle", 0.15, 0.05); tone(2093, 0.4, "triangle", 0.15, 0.15); },
  gavel: () => { tone(140, 0.25, "triangle", 0.5, 0, 60); noise(0.12, 0.5, 0, 600); },
  bid: () => tone(520, 0.09, "triangle", 0.15, 0, 780),
  rival: () => tone(330, 0.1, "sawtooth", 0.08, 0, 260),
  tick: () => tone(1200, 0.03, "square", 0.04),
  buzzer: () => { tone(160, 0.5, "sawtooth", 0.18); tone(110, 0.5, "sawtooth", 0.12, 0.05); },
  whoosh: () => noise(0.35, 0.15, 0, 1500),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, "triangle", 0.15, i * 0.1)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, "triangle", 0.15, i * 0.18)),
  heart: () => { tone(62, 0.12, "sine", 0.35, 0, 45); tone(55, 0.14, "sine", 0.28, 0.16, 40); },
  charge: (level: number) => tone(260 + level * 55, 0.07, "square", 0.05),
  stamp: () => { noise(0.1, 0.5, 0, 500); tone(95, 0.2, "triangle", 0.5, 0, 50); },
  // The rarer the find, the longer the fanfare.
  rarity: (r: "common" | "rare" | "epic" | "legendary") => {
    const notes = { common: [880], rare: [784, 1047], epic: [659, 880, 1175], legendary: [523, 659, 784, 1047, 1319] }[r];
    notes.forEach((f, i) => tone(f, 0.22, "triangle", 0.14, i * 0.08));
  },
  pop: () => tone(880, 0.12, "sine", 0.15, 0, 1400),
};

// THE AUCTIONEER'S VOICE: the phone's built-in text-to-speech (free, no API call).
export function say(text: string, fast = true) {
  if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = fast ? 1.35 : 1.05;
    u.pitch = 0.9;
    u.lang = "en-GB";
    window.speechSynthesis.speak(u);
  } catch { /* no voice available: the text on screen is enough */ }
}
