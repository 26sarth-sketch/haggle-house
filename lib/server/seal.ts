// SEALED ENVELOPES: the server has no database for game state, so it hands the
// phone an ENCRYPTED copy of each customer's secrets (true value, fake or not,
// price limits). The phone carries the envelope but cannot open it. Only the
// server, which holds the secret key, can. This stops players from peeking at
// the answers or editing them.
import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function key(): Buffer {
  const secret = process.env.GAME_SECRET || "dev-only-secret-change-me";
  return createHash("sha256").update(secret).digest(); // 32 bytes for AES-256
}

export function seal(data: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, body]).toString("base64url");
}

export function unseal<T>(token: string): T {
  const buf = Buffer.from(token, "base64url");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const body = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag); // fails if anyone tampered with the envelope
  return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8")) as T;
}
