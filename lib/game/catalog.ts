// The item catalog and the cast of customers.
// The GAME ENGINE uses this to decide what each item is really worth and
// whether it is fake. Gemini never decides these facts.

export interface CatalogItem {
  key: string;
  name: string;
  emoji: string;
  category: string;
  minValue: number; // value range of a GENUINE item
  maxValue: number;
  neutralClues: string[]; // shown to everyone, prove nothing
  realClues: string[]; // what you find when you inspect a genuine item
  fakeClues: string[]; // what you find when you inspect a fake
}

export const CATALOG: CatalogItem[] = [
  {
    key: "watch", name: "Regent gold watch", emoji: "⌚", category: "watch",
    minValue: 1500, maxValue: 2600,
    neutralClues: ["Scratched glass", "Worn leather strap"],
    realClues: ["Heavy, solid weight", "Serial number engraved on the back", "Smooth, silent second hand"],
    fakeClues: ["Logo slightly off-centre", "Feels too light for gold", "Second hand ticks loudly"],
  },
  {
    key: "guitar", name: "Vintage electric guitar", emoji: "🎸", category: "instrument",
    minValue: 900, maxValue: 1800,
    neutralClues: ["Faded paint", "Old strings"],
    realClues: ["Original pickups with date stamp", "Wood grain matches the era"],
    fakeClues: ["Headstock logo is a sticker", "Modern screws inside"],
  },
  {
    key: "football", name: "Signed match football", emoji: "⚽", category: "memorabilia",
    minValue: 300, maxValue: 900,
    neutralClues: ["Slightly deflated", "Comes in a plastic case"],
    realClues: ["Certificate with hologram", "Signature ink has aged naturally"],
    fakeClues: ["Signature looks printed", "No certificate, 'lost it'"],
  },
  {
    key: "ring", name: "Diamond engagement ring", emoji: "💍", category: "jewellery",
    minValue: 1200, maxValue: 3000,
    neutralClues: ["Small box included", "Band is a bit tarnished"],
    realClues: ["Hallmark stamp inside band", "Stone sparkles with rainbow flashes"],
    fakeClues: ["Stone fogs up when breathed on", "No hallmark stamp"],
  },
  {
    key: "vase", name: "Antique porcelain vase", emoji: "🏺", category: "antique",
    minValue: 400, maxValue: 1300,
    neutralClues: ["Dusty", "Tiny chip on the rim"],
    realClues: ["Hand-painted brush strokes", "Maker's mark under the base"],
    fakeClues: ["Pattern is a printed transfer", "Base looks freshly glazed"],
  },
  {
    key: "console", name: "Retro game console", emoji: "🎮", category: "electronics",
    minValue: 200, maxValue: 600,
    neutralClues: ["Yellowed plastic", "One controller included"],
    realClues: ["Original box and manual", "Boots up perfectly"],
    fakeClues: ["Cheap clone chip inside", "Logo font is wrong"],
  },
  {
    key: "coin", name: "Old gold coin", emoji: "🪙", category: "coin",
    minValue: 500, maxValue: 1200,
    neutralClues: ["Worn edges", "Kept in a velvet pouch"],
    realClues: ["Doesn't stick to a magnet", "Fine detail on the portrait"],
    fakeClues: ["Sticks slightly to a magnet", "Edges look machine-cut"],
  },
  {
    key: "painting", name: "Oil painting of a harbour", emoji: "🖼️", category: "art",
    minValue: 600, maxValue: 2500,
    neutralClues: ["Ornate frame", "Some cracks in the paint"],
    realClues: ["Visible brush texture", "Old gallery label on the back"],
    fakeClues: ["Surface is perfectly flat, like a print", "Canvas is brand new"],
  },
  {
    key: "camera", name: "Classic film camera", emoji: "📷", category: "electronics",
    minValue: 300, maxValue: 900,
    neutralClues: ["Leather case", "Strap is frayed"],
    realClues: ["Shutter fires crisply", "Serial matches the lens"],
    fakeClues: ["Lens is a cheap replacement", "Shutter sticks"],
  },
  {
    key: "comic", name: "First-edition comic book", emoji: "📚", category: "collectible",
    minValue: 250, maxValue: 1100,
    neutralClues: ["In a plastic sleeve", "Corners slightly bent"],
    realClues: ["Yellowed, aged paper", "Original cover price printed"],
    fakeClues: ["Bright white modern paper", "Reprint code on the last page"],
  },
  {
    key: "sneakers", name: "Limited-edition sneakers", emoji: "👟", category: "fashion",
    minValue: 250, maxValue: 750,
    neutralClues: ["Box included", "Barely worn"],
    realClues: ["Neat, even stitching", "Size label has a QR code that scans"],
    fakeClues: ["Glue marks around the sole", "Smells strongly of chemicals"],
  },
  {
    key: "necklace", name: "Pearl necklace", emoji: "📿", category: "jewellery",
    minValue: 400, maxValue: 1100,
    neutralClues: ["Clasp is loose", "Comes in a silk bag"],
    realClues: ["Pearls feel gritty against teeth", "Each pearl slightly different"],
    fakeClues: ["Pearls are perfectly identical", "Feels smooth like plastic"],
  },
];

export interface Persona {
  key: string;
  name: string;
  emoji: string;
  tagline: string; // shown to the player
  style: string; // how Gemini should act
  honest: boolean; // false = con artist (only ever sells fakes)
}

// Honest characters. Con artists are listed separately.
export const HONEST_PERSONAS: Persona[] = [
  { key: "rose", name: "Grandma Rose", emoji: "👵", tagline: "Sweet, sentimental, a bit forgetful", style: "warm, chatty, sentimental about the item, easily flattered, hates being lowballed", honest: true },
  { key: "ellis", name: "Professor Ellis", emoji: "🧑‍🏫", tagline: "Knows exactly what things are worth", style: "precise, a little smug, quotes market prices, respects fair offers", honest: true },
  { key: "dave", name: "Biker Dave", emoji: "🧔", tagline: "Gruff, impatient, needs cash fast", style: "short sentences, impatient, gruff but fair, wants to close quickly", honest: true },
  { key: "priya", name: "Student Priya", emoji: "👩‍🎓", tagline: "Needs rent money by Friday", style: "polite, nervous, explains she needs the money, accepts reasonable deals", honest: true },
  { key: "hank", name: "Haggler Hank", emoji: "🤠", tagline: "Loves a good bargain fight", style: "loud, playful, loves haggling, always counters at least once", honest: true },
  { key: "mei", name: "Collector Mei", emoji: "🧐", tagline: "Picky collector with deep pockets", style: "calm, picky, points out flaws, pays well for genuine pieces", honest: true },
  { key: "tiffany", name: "Rich Kid Tiffany", emoji: "💅", tagline: "Bored, rich, impulsive", style: "bored, dramatic, impulsive, cares about status more than price", honest: true },
  { key: "kyle", name: "Tech Bro Kyle", emoji: "🧑‍💻", tagline: "Talks in startup jargon", style: "uses startup jargon, overconfident, calls everything 'disruptive'", honest: true },
];

export const CON_PERSONAS: Persona[] = [
  { key: "vinnie", name: "Slick Vinnie", emoji: "🕴️", tagline: "Smooth talker with a gold tooth", style: "smooth, flattering, swears the item is genuine, acts offended when questioned, changes the subject when the player finds a flaw", honest: false },
  { key: "cordelia", name: "Lady Cordelia", emoji: "👒", tagline: "Claims to be minor royalty", style: "posh, theatrical, invents a grand family history for the item, acts insulted by low offers", honest: false },
  { key: "jack", name: "Lucky Jack", emoji: "🎩", tagline: "Always has a 'once in a lifetime' deal", style: "fast-talking salesman, creates urgency ('another buyer is waiting'), never admits doubt", honest: false },
];
