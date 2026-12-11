// ITEM RARITY: a game-style label based on how valuable an item looks.
// For sellers this uses the CLAIMED price, so a fake can look "Legendary" too. That's the con!
export type Rarity = "common" | "rare" | "epic" | "legendary";

export function rarityFor(value: number): Rarity {
  if (value >= 2200) return "legendary";
  if (value >= 1300) return "epic";
  if (value >= 600) return "rare";
  return "common";
}

export const RARITY_LABEL: Record<Rarity, { text: string; color: string }> = {
  common: { text: "COMMON", color: "bg-stone-500 text-white" },
  rare: { text: "RARE", color: "bg-sky-600 text-white" },
  epic: { text: "EPIC", color: "bg-purple-700 text-white" },
  legendary: { text: "LEGENDARY", color: "bg-amber-500 text-stone-900" },
};
