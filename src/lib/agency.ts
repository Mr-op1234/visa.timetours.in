import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getDb } from "./db";

// The agency has one fixed login, set in .env.local. It has its own cookie and
// table, so a traveller's session can never count as an agency session.

const COOKIE = "agency_session";
const LIFETIME_MS = 12 * 60 * 60 * 1000;

const sha256 = (text: string) => createHash("sha256").update(text).digest();

function credentials() {
  const email = process.env.AGENCY_EMAIL?.trim().toLowerCase();
  const password = process.env.AGENCY_PASSWORD;
  return email && password ? { email, password } : null;
}

/** Changes with the login, so changing the password ends every session. */
const loginId = () => {
  const login = credentials();
  return login && sha256(JSON.stringify([login.email, login.password])).toString("hex");
};

export const isAgencyEmail = (email: string) => credentials()?.email === email;

export function checkAgencyPassword(password: string) {
  const login = credentials();
  return login !== null && timingSafeEqual(sha256(password), sha256(login.password));
}

export async function startAgencySession() {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const db = getDb();
  db.prepare("DELETE FROM agency_sessions WHERE expires_at <= ?").run(now);
  db.prepare("INSERT INTO agency_sessions (token_hash, login_id, expires_at) VALUES (?, ?, ?)").run(
    sha256(token).toString("hex"),
    loginId(),
    now + LIFETIME_MS,
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: LIFETIME_MS / 1000,
  });
}

/** Every agency page and action must call this itself. */
export async function getCurrentAgency(): Promise<{ email: string } | null> {
  await connection(); // always checked per request, never prerendered
  const token = (await cookies()).get(COOKIE)?.value;
  const login = credentials();
  if (!token || !login) return null;
  const session = getDb()
    .prepare(
      "SELECT 1 FROM agency_sessions WHERE token_hash = ? AND login_id = ? AND expires_at > ?",
    )
    .get(sha256(token).toString("hex"), loginId(), Date.now());
  return session ? { email: login.email } : null;
}

export async function endAgencySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    getDb()
      .prepare("DELETE FROM agency_sessions WHERE token_hash = ?")
      .run(sha256(token).toString("hex"));
  }
  store.delete(COOKIE);
}
