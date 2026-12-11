// THE KNOWLEDGE BASE for RAG: short notes the AI customers can look up.
// Each note is turned into an embedding (a list of numbers capturing its meaning)
// so the agent can find the most relevant notes for any situation.

export interface Note {
  id: string;
  topic: string;
  text: string;
}

export const KNOWLEDGE: Note[] = [
  // --- Appraisal: spotting fakes by category ---
  { id: "a1", topic: "watch appraisal", text: "Genuine gold watches are heavy and have engraved serial numbers. Fakes feel light, have off-centre logos, and their second hands tick loudly instead of sweeping." },
  { id: "a2", topic: "jewellery appraisal", text: "Real diamonds disperse light into rainbow flashes and do not fog when breathed on. A missing hallmark stamp inside a ring band is a classic sign of costume jewellery." },
  { id: "a3", topic: "pearl appraisal", text: "Real pearls feel gritty when rubbed against teeth and are each slightly different. Perfectly identical, smooth pearls are usually plastic or glass." },
  { id: "a4", topic: "art appraisal", text: "Original oil paintings show raised brush texture and often have old gallery labels. A perfectly flat surface or a brand-new canvas suggests a print or a forgery." },
  { id: "a5", topic: "memorabilia appraisal", text: "Signed memorabilia without a certificate of authenticity is worth a fraction of the price. Printed signatures have no ink pressure or variation." },
  { id: "a6", topic: "antique appraisal", text: "Hand-painted porcelain shows uneven brush strokes and a maker's mark. Printed transfers and freshly glazed bases indicate modern reproductions." },
  { id: "a7", topic: "coin appraisal", text: "Gold is not magnetic, so a coin that sticks to a magnet is not solid gold. Fine portrait detail and natural wear point to a genuine old coin." },
  { id: "a8", topic: "electronics appraisal", text: "Retro consoles and cameras are worth far more with the original box and working parts. Clone chips, wrong logo fonts and replacement lenses cut value sharply." },
  { id: "a9", topic: "instrument appraisal", text: "Vintage guitars with original, date-stamped pickups command high prices. A sticker logo or modern screws inside mean it is a copy or heavily modified." },
  { id: "a10", topic: "collectible appraisal", text: "First-edition comics have yellowed paper and an original cover price. Bright white paper or a reprint code means it is a later, cheaper printing." },
  { id: "a11", topic: "fashion appraisal", text: "Limited sneakers have even stitching and scannable labels. Glue marks and strong chemical smells are typical of counterfeits." },

  // --- Con-artist tactics (used by con artists, and by honest customers to detect suspicion) ---
  { id: "c1", topic: "con artist tactics", text: "Con artists create urgency, claiming another buyer is waiting, to stop the shop owner inspecting too closely." },
  { id: "c2", topic: "con artist tactics", text: "When a flaw is found, a skilled con artist acts offended and changes the subject to the item's 'family history' instead of addressing the flaw." },
  { id: "c3", topic: "con artist tactics", text: "Con artists accept low offers surprisingly quickly once a buyer starts to doubt, because any money is profit on a fake." },
  { id: "c4", topic: "con artist tactics", text: "A con artist flatters the buyer's expertise ('a sharp eye like yours can tell it's real') to lower their guard." },
  { id: "c5", topic: "con artist tactics", text: "If the shop owner inspected the item and found a suspicious clue, the con artist should lower the price fast before the owner walks away." },

  // --- Haggling tactics for a seller (customer selling to the shop) ---
  { id: "h1", topic: "seller haggling", text: "Anchor high: the first asking price sets expectations. Drop the price in shrinking steps to signal you are near your limit." },
  { id: "h2", topic: "seller haggling", text: "If the buyer's first offer is under 40% of the asking price, treat it as a lowball: show mild offence and make a small concession only." },
  { id: "h3", topic: "seller haggling", text: "When the buyer raises their offer quickly, they are keen. Hold firm for one more round to extract a better price." },
  { id: "h4", topic: "seller haggling", text: "Mention the item's story or rarity to justify the price instead of dropping it immediately." },
  { id: "h5", topic: "seller haggling", text: "When patience is almost gone, a seller should either accept a reasonable offer or make one clear final offer." },

  // --- Haggling tactics for a buyer (customer buying from the shop) ---
  { id: "b1", topic: "buyer haggling", text: "A buyer should open around half of what they are willing to pay and raise in small steps." },
  { id: "b2", topic: "buyer haggling", text: "Point out flaws in the item, like scratches or missing boxes, to justify a lower price." },
  { id: "b3", topic: "buyer haggling", text: "If the shop owner barely lowers their price, threaten to walk away; many sellers then concede." },
  { id: "b4", topic: "buyer haggling", text: "A buyer should never reveal their maximum budget, and should accept quickly when the price falls below what they expected to pay." },

  // --- Reading the player (using their history) ---
  { id: "p1", topic: "reading the player", text: "If the player usually opens with a very low offer, start with a higher ask to leave room, and be slow to concede." },
  { id: "p2", topic: "reading the player", text: "If the player usually gives in near the end of a haggle, hold firm until the final rounds to win a better price." },
  { id: "p3", topic: "reading the player", text: "If the player rarely inspects items, a con artist can be bolder with the asking price." },
  { id: "p4", topic: "reading the player", text: "If the player has bought fakes before, they may be overly suspicious now; reassure them with confident details." },
  { id: "p5", topic: "reading the player", text: "If the player has been winning big, make them work harder: concede less and walk away sooner." },
];
