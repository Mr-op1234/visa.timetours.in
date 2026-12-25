import "server-only";
import { headers } from "next/headers";

// Slows down password guessing: after too many wrong tries for one email from
// one address, signing in is refused for a while. Kept in memory, so a restart
// clears it. Counting per address stops a stranger from locking out the owner.

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;

export const TOO_MANY_ATTEMPTS = "Too many wrong attempts. Wait 15 minutes, then try again.";

// Only the header set by the proxy in front can be trusted: a visitor could
// send any other one with a made-up address on every try.
const ADDRESS_HEADER = process.env.RAILWAY_ENVIRONMENT_ID ? "x-real-ip" : "cf-connecting-ip";

type Attempts = { failures: number; until: number };
const store = globalThis as unknown as { loginAttempts?: Map<string, Attempts> };
const attempts = (store.loginAttempts ??= new Map());

export async function loginAttempt(email: string) {
  const address = (await headers()).get(ADDRESS_HEADER) ?? "local";
  const key = `${address} ${email}`;
  const now = Date.now();
  for (const [other, { until }] of attempts) if (until <= now) attempts.delete(other);

  // Counted before the password is checked, so parallel guesses count too.
  const current = attempts.get(key) ?? { failures: 0, until: now + WINDOW_MS };
  const blocked = current.failures >= MAX_FAILURES;
  if (!blocked) attempts.set(key, { ...current, failures: current.failures + 1 });
  return { blocked, succeeded: () => attempts.delete(key) };
}
