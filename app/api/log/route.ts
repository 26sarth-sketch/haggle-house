// POST /api/log: the phone reports end-of-game results and feedback-form answers.
import { logEvent } from "@/lib/server/log";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const kind = body.kind === "feedback" ? "feedback" : body.kind === "session_end" ? "session_end" : null;
  if (!kind) return Response.json({ error: "Unknown log kind" }, { status: 400 });
  // Keep only small, simple fields.
  const data = JSON.parse(JSON.stringify(body.data ?? {}).slice(0, 4000) || "{}");
  await logEvent(kind, { player: String(body.player ?? "").slice(0, 40), sessionId: body.sessionId, ...data });
  return Response.json({ ok: true });
}
