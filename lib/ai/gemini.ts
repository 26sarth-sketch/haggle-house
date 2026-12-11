// Connection to Google Gemini models, through OPENROUTER (the AI gateway Mesa provided).
// OpenRouter gives one key that can call Gemini models with an OpenAI-style API.
// Runs ONLY on the server, because it uses the secret key.
import "server-only";

const BASE_URL = "https://openrouter.ai/api/v1";

// Chosen models (see LEARNING_NOTES.md, "Model choice"). Each can be changed in Vercel
// without touching code by setting the matching environment variable.
export const CHAT_MODEL = process.env.GEMINI_MODEL || "google/gemini-3.6-flash";
export const BACKUP_MODEL = process.env.GEMINI_BACKUP_MODEL || "google/gemini-3.5-flash-lite";
export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "google/gemini-embedding-2";

function apiKey() {
  // OPENROUTER_API_KEY is the main name; GEMINI_API_KEY also works so either label is fine.
  const key = process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY is not set");
  return key;
}

export function hasKey() {
  return Boolean(process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY);
}

// ---------- Message and tool shapes (OpenAI / OpenRouter format) ----------
export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string }; // arguments is a JSON string
}
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; [extra: string]: unknown }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters?: Record<string, unknown>; // JSON Schema
}

export type ToolChoice = "auto" | "required" | { type: "function"; function: { name: string } };

async function callOpenRouter(path: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
      "X-Title": "Haggle House",
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  // OpenRouter can report errors with an error object, sometimes even on HTTP 200.
  if (!res.ok || json.error) {
    const code = json.error?.code ?? res.status;
    throw new Error(`OpenRouter ${code}: ${json.error?.message ?? res.statusText}`);
  }
  return json;
}

// One "turn" of the conversation: send messages + tools, get back the model's reply.
export async function chat(opts: { model: string; messages: ChatMessage[]; tools: ToolDeclaration[]; toolChoice: ToolChoice }) {
  const json = await callOpenRouter("/chat/completions", {
    model: opts.model,
    messages: opts.messages,
    tools: opts.tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters ?? { type: "object", properties: {} } },
    })),
    tool_choice: opts.toolChoice,
    temperature: 0.8,
    reasoning: { effort: "minimal", exclude: true }, // fastest responses, hide hidden thinking
  });
  const message = json.choices?.[0]?.message;
  if (!message) throw new Error("OpenRouter returned no message");
  return message as { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; [extra: string]: unknown };
}

// Turn texts into embeddings (lists of numbers that capture meaning) for RAG.
export async function embed(texts: string[]): Promise<number[][]> {
  const json = await callOpenRouter("/embeddings", { model: EMBEDDING_MODEL, input: texts, encoding_format: "float" });
  const data: { index: number; embedding: number[] }[] = json.data ?? [];
  const vectors = [...data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  if (vectors.length !== texts.length) throw new Error("Embedding count mismatch");
  return vectors;
}

// Run a promise but give up after `ms` milliseconds (so a slow AI never freezes the game).
export async function withTimeout<T>(p: Promise<T>, ms: number, label = "Gemini"): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Turn any error into a short, human-readable reason for the logs.
export function describeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/ 429|rate limit/i.test(msg)) return "Rate limit hit";
  if (/ 402|credits/i.test(msg)) return "Out of API credits";
  if (/timed out| 408| 524| 504/i.test(msg)) return "Gemini too slow (timeout)";
  if (/ 401| 403|API key|auth/i.test(msg)) return "API key problem";
  if (/not set/i.test(msg)) return "No API key configured";
  if (/ 404|not found|no endpoints/i.test(msg)) return "Model not available";
  if (/ 502| 503| 529|overloaded|unavailable/i.test(msg)) return "Gemini provider unavailable";
  return msg.slice(0, 120);
}
