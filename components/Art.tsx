// PAINTED GAME ART: item pictures generated with Google's Gemini image model.
// Items are matched by their emoji (every item in the game carries one), with the
// emoji kept as a fallback if a picture is missing.
const ITEM_ART: Record<string, string> = {
  "⌚": "watch", "🎸": "guitar", "⚽": "football", "💍": "ring", "🏺": "vase", "🎮": "console",
  "🪙": "coin", "🖼️": "painting", "📷": "camera", "📚": "comic", "👟": "sneakers", "📿": "necklace",
  "🧦": "socks", "💡": "lamp", "☕": "mug",
  "🫖": "teaset", "🔭": "telescope", "🏏": "cricketbat", "📻": "radio", "⌨️": "typewriter", "💿": "vinyl",
  "⏱️": "pocketwatch", "🗡️": "sword", "🦴": "fossil", "👑": "crown", "📰": "newspapers", "🪴": "flowerpot", "🦆": "duck",
};

export function ItemArt({ emoji, className = "", style }: { emoji: string; className?: string; style?: React.CSSProperties }) {
  const file = ITEM_ART[emoji];
  if (!file) return <span className={className} style={style}>{emoji}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/items/${file}.png`} alt="" draggable={false} className={`object-contain drop-shadow-[0_4px_4px_rgba(0,0,0,0.45)] select-none ${className}`} style={style} />;
}

export const itemFile = (emoji: string) => (ITEM_ART[emoji] ? `/items/${ITEM_ART[emoji]}.png` : null);
