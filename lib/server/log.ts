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
    // New Supabase secret keys (sb_secret_...) go only in the apikey header; old JWT keys also need Authorization.
    const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" };
    if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/events`, {
      method: "POST",
      headers,
      body: JSON.stringify({ kind, player: data.player ?? null, session_id: data.sessionId ?? null, data: row }),
    });
    if (!res.ok) console.error("[haggle-log] database refused the row", res.status, (await res.text()).slice(0, 200));
  } catch (e) {
    console.error("[haggle-log] failed to save to database", e);
  }
}
