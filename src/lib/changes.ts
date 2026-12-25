import "server-only";
import { getDb } from "./db";
import type { Change } from "./visa/review";

/** Remembers what was changed on an application after it was first submitted. */
export function recordChange(
  by: Change["by"],
  applicationId: string,
  label: string,
  before: string,
  after: string,
) {
  getDb()
    .prepare(
      `INSERT INTO changes ("by", application_id, label, before, after, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(by, applicationId, label, before, after, Date.now());
}
