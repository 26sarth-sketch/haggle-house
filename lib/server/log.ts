// USAGE LOGGING: every AI decision, game result and feedback form is recorded.
// Always printed to the server logs (visible in Vercel → Logs).
// If a Supabase database is configured, it is also saved there for analysis (Milestone 4).
import "server-only";

export type LogKind = "ai_decision" | "day_plan" | "auction" | "session_start" | "day_end" | "session_end" | "feedback" | "error";

export async function logEvent(kind: LogKind, data: Record<string, unknown>) {
  const row = { kind, created_at: new Date().toISOString(), ...data };
  console.log("[haggle-log]", JSON.stringify(row));

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/events`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ kind, player: data.player ?? null, session_id: data.sessionId ?? null, data: row }),
    });
  } catch (e) {
    console.error("[haggle-log] failed to save to database", e);
  }
}
