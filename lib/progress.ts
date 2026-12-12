// YOUR PROGRESS, saved on this phone only (localStorage): top runs, the daily crate and chosen styles.

function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: play on */ }
}

// ---------- Top runs ----------
export interface Run { name: string; score: number; won: boolean; day: number; at: number }
export const loadBoard = () => read<Run[]>("hh_board", []);
export function addRun(run: Run): Run[] {
  const board = [...loadBoard(), run].sort((a, b) => b.score - a.score).slice(0, 10);
  write("hh_board", board);
  return board;
}

// ---------- The daily crate ----------
// Everyone's crate changes at the same moment: midnight in India.
const DAY_MS = 86_400_000;
const IST = 5.5 * 3_600_000;
const FIRST = Date.UTC(2026, 11, 12) / DAY_MS; // crate #1 was 12 Dec 2026
export const dailyNumber = (now = Date.now()) => Math.max(1, Math.floor((now + IST) / DAY_MS) - FIRST + 1);
export function untilNextDaily(now = Date.now()) {
  const left = DAY_MS - ((now + IST) % DAY_MS);
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return h ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

// One mark per moment of the auction. They tell the story without giving away what was in the crate.
export type DailyMark = "held" | "outbid" | "sniped";
export const MARKS: Record<DailyMark, { text: string; color: string; label: string }> = {
  held: { text: "🟩", color: "#5fd13a", label: "Nobody answered" },
  outbid: { text: "🟨", color: "#ffcf33", label: "A rival outbid you" },
  sniped: { text: "🟥", color: "#ff4d5e", label: "Sniped at the last second" },
};
export interface DailyOutcome { num: number; won: boolean; score: number; dodged: boolean; marks: DailyMark[] }
export interface DailySave { last: DailyOutcome | null; streak: number; best: number }
export const loadDaily = () => read<DailySave>("hh_daily", { last: null, streak: 0, best: 0 });
export function saveDaily(o: DailyOutcome): DailySave {
  const old = loadDaily();
  if (old.last?.num === o.num) return old; // only the first try counts
  const next = { last: o, streak: old.last?.num === o.num - 1 ? old.streak + 1 : 1, best: Math.max(old.best, o.score) };
  write("hh_daily", next);
  return next;
}
export function dailyText(o: DailyOutcome, streak: number, url: string) {
  const n = Math.abs(o.score).toLocaleString("en-IN");
  const result = o.won ? `${o.score >= 0 ? "📈 +" : "📉 −"}${n} profit` : o.dodged ? "😅 Dodged a dud" : "💔 Let a good one go";
  const squares = o.marks.map((m, i) => (i && i % 8 === 0 ? "\n" : "") + MARKS[m].text).join(""); // rows of 8
  return [`Haggle House Daily #${o.num} 🔨`, `${squares || "⬜"} ${o.won ? "🏆" : "🚪"}`, result, streak > 1 ? `🔥 ${streak} day streak` : "", url].filter(Boolean).join("\n");
}
