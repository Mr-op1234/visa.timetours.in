import "server-only";
import { getDb } from "./db";
import { hashPassword, verifyPassword } from "./password";

export type Traveller = { id: number; email: string };

/** Returns null when the email already has an account. */
export async function createTraveller(
  email: string,
  password: string,
): Promise<Traveller | null> {
  const passwordHash = await hashPassword(password);
  const row = getDb()
    .prepare(
      `INSERT INTO travellers (email, password_hash, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email`,
    )
    .get(email, passwordHash, Date.now()) as Traveller | undefined;
  return row ?? null;
}

export async function checkTraveller(
  email: string,
  password: string,
): Promise<Traveller | null> {
  const row = getDb()
    .prepare("SELECT id, email, password_hash FROM travellers WHERE email = ?")
    .get(email) as (Traveller & { password_hash: string }) | undefined;
  const valid = await verifyPassword(password, row?.password_hash);
  return row && valid ? { id: row.id, email: row.email } : null;
}
