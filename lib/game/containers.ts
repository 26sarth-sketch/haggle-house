// CONTAINER TYPES for the morning auction. Each morning three of them go under the hammer, one after another.
// Pure data, safe to use on both the phone and the server.
export type ContainerKey = "storage" | "garage" | "shipping" | "vault";

export interface ContainerType {
  key: ContainerKey;
  name: string;
  plate: string; // shown on the door frame
  door: string; // painted door picture
  frame: [string, string]; // frame colours
  items: number; // how many things inside
  visible: number; // how many you can see out in the open (the rest are sealed mystery boxes)
  extraJunk: number; // more junk than usual
  valueMult: number; // how worn/valuable the real items are
  jackpot: number; // chance of a jackpot treasure
  tagline: string;
  risk: "Low" | "Medium" | "High" | "Very high";
}

export const CONTAINERS: Record<ContainerKey, ContainerType> = {
  garage: { key: "garage", name: "Old Garage", plate: "GARAGE", door: "/scenes/door-garage.jpg", frame: ["#6b5f52", "#332a22"], items: 9, visible: 5, extraJunk: 4, valueMult: 0.4, jackpot: 0.05, tagline: "Cheap, but lots of junk", risk: "Low" },
  storage: { key: "storage", name: "Storage Unit", plate: "UNIT", door: "/scenes/door-storage.jpg", frame: ["#a85a24", "#5e2d12"], items: 8, visible: 4, extraJunk: 3, valueMult: 0.48, jackpot: 0.08, tagline: "A balanced gamble", risk: "Medium" },
  shipping: { key: "shipping", name: "Shipping Container", plate: "BAY", door: "/scenes/door-shipping.jpg", frame: ["#3c6482", "#1b3346"], items: 11, visible: 6, extraJunk: 4, valueMult: 0.42, jackpot: 0.15, tagline: "Huge haul, huge price", risk: "High" },
  vault: { key: "vault", name: "Bank Vault", plate: "VAULT", door: "/scenes/door-vault.jpg", frame: ["#4c4a4e", "#1c1b1f"], items: 7, visible: 3, extraJunk: 0, valueMult: 0.5, jackpot: 0.3, tagline: "Tiny but rich. Maybe a treasure", risk: "Very high" },
};

// Today's three containers, in auction order (different each day, fixed by the game's seed).
export function containersForDay(seed: string, day: number): ContainerKey[] {
  const all: ContainerKey[] = ["garage", "storage", "shipping", "vault"];
  let h = 0;
  for (const c of `${seed}:${day}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const drop = day === 1 ? "vault" : all[h % 4]; // day 1 never offers the vault
  return all.filter((k) => k !== drop);
}
