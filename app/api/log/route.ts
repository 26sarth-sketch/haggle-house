// POST /api/log: the phone reports who started playing, how far they got, results and feedback answers.
import { logEvent } from "@/lib/server/log";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const kind = (["feedback", "session_start", "day_end", "session_end"] as const).find((k) => k === body.kind) ?? null;
  if (!kind) return Response.json({ error: "Unknown log kind" }, { status: 400 });
  // Keep only small, simple fields.
  const data = JSON.parse(JSON.stringify(body.data ?? {}).slice(0, 4000) || "{}");
  await logEvent(kind, { player: String(body.player ?? "").slice(0, 40), sessionId: body.sessionId, ...data });
  return Response.json({ ok: true });
}
