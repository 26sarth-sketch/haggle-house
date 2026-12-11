// GET /api/health: a quick check for troubleshooting ("is the AI connected?").
// Never returns the key itself, only whether one is set.
import { connection } from "next/server";
import { CHAT_MODEL, BACKUP_MODEL, EMBEDDING_MODEL, hasKey } from "@/lib/ai/gemini";

export async function GET() {
  await connection(); // run on every request, not once at build time
  return Response.json({ ok: true, hasKey: hasKey(), chatModel: CHAT_MODEL, backupModel: BACKUP_MODEL, embeddingModel: EMBEDDING_MODEL });
}
