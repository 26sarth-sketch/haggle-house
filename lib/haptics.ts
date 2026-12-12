// Little vibrations on phones that support them (Android; iPhones ignore this). Off when the sound is muted.
import { isMuted } from "./sound";
const PATTERNS = { tap: 12, bid: 25, charge: 8, sold: [40, 40, 90], win: [30, 40, 30, 40, 120], bad: [120, 60, 120], heart: [18, 90, 14] } as const;
export function buzz(k: keyof typeof PATTERNS) {
  if (isMuted() || typeof navigator === "undefined" || !navigator.vibrate) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try { navigator.vibrate(PATTERNS[k] as number | number[]); } catch { /* not allowed yet */ }
}
