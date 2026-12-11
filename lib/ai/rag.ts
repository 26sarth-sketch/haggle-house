// RAG: Retrieval-Augmented Generation.
// 1. Turn every knowledge note into an embedding (numbers that capture meaning).
// 2. Turn the agent's question into an embedding too.
// 3. Find the notes whose numbers are closest (cosine similarity), return the top 3.
// If the embedding service fails, fall back to simple keyword matching.
import "server-only";
import { getClient, EMBEDDING_MODEL } from "./gemini";
import { KNOWLEDGE, type Note } from "./knowledge";

let noteVectors: number[][] | null = null; // cached in memory after the first request

function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

async function embed(texts: string[]): Promise<number[][]> {
  const res = await getClient().models.embedContent({
    model: EMBEDDING_MODEL,
    contents: texts,
    config: { outputDimensionality: 768 },
  });
  const vectors = (res.embeddings ?? []).map((e) => e.values ?? []);
  if (vectors.length !== texts.length) throw new Error("Embedding count mismatch");
  return vectors;
}

async function getNoteVectors() {
  if (!noteVectors) {
    // gemini-embedding-2 uses text prefixes instead of a taskType setting.
    noteVectors = await embed(KNOWLEDGE.map((n) => `title: ${n.topic} | text: ${n.text}`));
  }
  return noteVectors;
}

function keywordSearch(query: string, k: number): Note[] {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  return KNOWLEDGE.map((n) => {
    const hay = (n.topic + " " + n.text).toLowerCase();
    return { n, score: words.filter((w) => hay.includes(w)).length };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.n);
}

export async function searchKnowledge(query: string, k = 3): Promise<{ notes: Note[]; method: "embeddings" | "keyword" }> {
  try {
    const [vectors, [q]] = await Promise.all([getNoteVectors(), embed([`task: search result | query: ${query}`])]);
    const ranked = KNOWLEDGE.map((n, i) => ({ n, score: cosine(q, vectors[i]) })).sort((a, b) => b.score - a.score);
    return { notes: ranked.slice(0, k).map((x) => x.n), method: "embeddings" };
  } catch {
    return { notes: keywordSearch(query, k), method: "keyword" };
  }
}

// ---------- Player history ("memory" of how this player haggles) ----------
export interface HaggleRecord {
  role: "seller" | "buyer"; // customer's role
  category: string;
  openingPct: number; // player's first offer as % of the customer's first price
  rounds: number;
  outcome: "deal" | "walk" | "pass";
  inspected: boolean;
  boughtFake: boolean;
}

export function summarisePlayer(history: HaggleRecord[]) {
  if (!history.length) return { haggles: 0, summary: "New player: no history yet. Play it safe and observe." };
  const buys = history.filter((h) => h.role === "seller");
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const avgOpening = avg(buys.map((h) => h.openingPct));
  const avgRounds = avg(history.map((h) => h.rounds));
  const inspectRate = Math.round((history.filter((h) => h.inspected).length / history.length) * 100);
  const fakesBought = history.filter((h) => h.boughtFake).length;
  const walkouts = history.filter((h) => h.outcome === "walk").length;

  const traits: string[] = [];
  if (buys.length) traits.push(avgOpening < 45 ? `opens low (about ${avgOpening}% of the asking price)` : `opens fairly high (about ${avgOpening}% of the asking price)`);
  traits.push(avgRounds >= 3 ? "haggles for several rounds before deciding" : "decides quickly, usually within 2 rounds");
  traits.push(inspectRate >= 60 ? "usually inspects items carefully" : "often skips inspecting items");
  if (fakesBought) traits.push(`has been fooled by ${fakesBought} fake(s) before`);
  if (walkouts) traits.push(`has pushed ${walkouts} customer(s) into walking out`);

  return {
    haggles: history.length,
    avgOpeningPct: avgOpening,
    avgRounds,
    inspectRatePct: inspectRate,
    fakesBought,
    summary: `This player ${traits.join("; ")}.`,
  };
}
