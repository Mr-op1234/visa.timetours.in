import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const OPTIONS = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, OPTIONS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored?: string) {
  // With no account we still do the work, so response time does not reveal
  // whether an email is registered.
  const [salt, key] = (stored ?? `${"00".repeat(16)}:${"00".repeat(KEY_LENGTH)}`)
    .split(":")
    .map((part) => Buffer.from(part, "hex"));
  const matches = timingSafeEqual(await derive(password, salt), key);
  return matches && stored !== undefined;
}
