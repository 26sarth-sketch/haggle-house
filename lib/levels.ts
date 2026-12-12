// SHOP LEVELS: XP from every game builds your shop up across replays (saved on the phone).
// Each level gives a better-looking shop and more starting cash.
export interface ShopLevel {
  level: number;
  title: string;
  emoji: string;
  xp: number; // XP needed to reach this level
  startBonus: number; // extra starting cash
  wall: string; // CSS background for the shop wall
  counter: string; // CSS colour for the counter top trim
  decor: string[]; // decorations hung on the wall
  perk: string;
}

export const LEVELS: ShopLevel[] = [
  { level: 1, title: "Junk Stall", emoji: "🧺", xp: 0, startBonus: 0,
    wall: "linear-gradient(180deg,#ffb36b 0%,#f08a4a 100%)", counter: "#a0744a", decor: ["🕸️"], perk: "A humble start" },
  { level: 2, title: "Corner Pawn", emoji: "🏚️", xp: 400, startBonus: 250,
    wall: "linear-gradient(180deg,#ffd166 0%,#f5a83c 100%)", counter: "#c48a52", decor: ["💡", "🪴"], perk: "+250 starting cash, a lamp and a plant" },
  { level: 3, title: "Trusted Dealer", emoji: "🏪", xp: 1000, startBonus: 500,
    wall: "linear-gradient(180deg,#5fe0c0 0%,#1fae9a 100%)", counter: "#d4a017", decor: ["💡", "🖼️", "🪴"], perk: "+500 starting cash, green walls and gold trim" },
  { level: 4, title: "Antique Emporium", emoji: "🏛️", xp: 1800, startBonus: 750,
    wall: "linear-gradient(180deg,#d79bff 0%,#8a4be0 100%)", counter: "#e0b84a", decor: ["🏮", "🕰️", "🖼️", "🏺"], perk: "+750 starting cash, velvet walls and a grandfather clock" },
  { level: 5, title: "Haggle Legend", emoji: "👑", xp: 3000, startBonus: 1000,
    wall: "radial-gradient(ellipse at top,#fff0a0 0%,#ffb92e 75%)", counter: "#ffd54f", decor: ["✨", "👑", "🏆", "✨"], perk: "+1,000 starting cash and a golden palace" },
];

export function levelFor(xp: number): ShopLevel {
  return [...LEVELS].reverse().find((l) => xp >= l.xp) ?? LEVELS[0];
}
export function nextLevel(xp: number): ShopLevel | null {
  return LEVELS.find((l) => l.xp > xp) ?? null;
}
export function levelProgress(xp: number) {
  const cur = levelFor(xp);
  const next = nextLevel(xp);
  if (!next) return 1;
  return (xp - cur.xp) / (next.xp - cur.xp);
}

export interface XpBreakdown { label: string; icon: string; xp: number }

// How much XP a finished game earns.
export function xpForGame(r: { profit: number; deals: number; fakesSpotted: number; auctionsWon: number; won: boolean }): XpBreakdown[] {
  return [
    { label: "Profit", icon: "📈", xp: Math.max(0, Math.round(r.profit / 5)) },
    { label: "Deals", icon: "🤝", xp: r.deals * 20 },
    { label: "Fakes spotted", icon: "🕵️", xp: r.fakesSpotted * 40 },
    { label: "Auctions won", icon: "🔨", xp: r.auctionsWon * 50 },
    { label: "Shop saved", icon: "🏆", xp: r.won ? 100 : 0 },
  ].filter((b) => b.xp > 0);
}
