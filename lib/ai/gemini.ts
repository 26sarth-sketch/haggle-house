// Connection to Google Gemini. Runs ONLY on the server, because it uses the secret key.
import "server-only";
import { GoogleGenAI } from "@google/genai";

// Chosen model (see LEARNING_NOTES.md, "Model choice"). Can be changed in Vercel
// without touching code by setting the GEMINI_MODEL environment variable.
export const CHAT_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
// Backup model if the main one is unavailable for this key.
export const BACKUP_MODEL = process.env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite";
export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-2";

let client: GoogleGenAI | null = null;
export function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

export function hasKey() {
  return Boolean(process.env.GEMINI_API_KEY);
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
  if (/429|RESOURCE_EXHAUSTED|rate/i.test(msg)) return "Rate limit hit";
  if (/timed out/i.test(msg)) return "Gemini too slow (timeout)";
  if (/API key|PERMISSION_DENIED|401|403/i.test(msg)) return "API key problem";
  if (/not set/i.test(msg)) return "No API key configured";
  if (/404|NOT_FOUND|not found/i.test(msg)) return "Model not available";
  return msg.slice(0, 120);
}
