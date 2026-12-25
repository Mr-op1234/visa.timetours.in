import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getDb } from "./db";
import type { Traveller } from "./travellers";

const COOKIE = "visa_session";
const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

// Only the hash is stored, so a copy of the database cannot be used to sign in.
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function startSession(travellerId: number) {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  db.prepare(
    "INSERT INTO sessions (token_hash, traveller_id, expires_at) VALUES (?, ?, ?)",
  ).run(hashToken(token), travellerId, now + LIFETIME_MS);

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: LIFETIME_MS / 1000,
  });
}

export async function getCurrentTraveller(): Promise<Traveller | null> {
  await connection(); // always checked per request, never prerendered
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT t.id, t.email FROM sessions s
       JOIN travellers t ON t.id = s.traveller_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), Date.now()) as Traveller | undefined;
  return row ?? null;
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    getDb()
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(hashToken(token));
  }
  store.delete(COOKIE);
}
