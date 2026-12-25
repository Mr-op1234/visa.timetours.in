import "server-only";
import { randomUUID } from "node:crypto";
import { toApplication, type Application, type ApplicationRow } from "./applications";
import { recordChange } from "./changes";
import { getDb } from "./db";
import { applyChanges, completedSections, withoutFiles } from "./visa/answers";
import {
  agencyMayEdit,
  describeChanges,
  describeTarget,
  MAX_COMMENT,
  WHOLE,
  withoutSignature,
  type Change,
} from "./visa/review";

// The agency's view of applications. It sees submitted ones and those it sent
// back for corrections; drafts never submitted stay private to the traveller. Callers must check getCurrentAgency().

/** The queue: first come first served, so the newest is last. */
export function listForAgency(): Application[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM applications WHERE status = 'submitted' OR returned_at IS NOT NULL
       ORDER BY submitted_at, rowid`,
    )
    .all() as ApplicationRow[];
  return rows.map(toApplication);
}

/** Forms started but never submitted. Their answers stay private. */
export function listDrafts() {
  const rows = getDb()
    .prepare(
      `SELECT a.*, t.email FROM applications a JOIN travellers t ON t.id = a.traveller_id
       WHERE a.submitted_at IS NULL ORDER BY a.updated_at DESC`,
    )
    .all() as (ApplicationRow & { email: string })[];
  return rows.map((row) => ({
    email: row.email,
    done: completedSections(toApplication(row).answers),
    updatedAt: row.updated_at,
  }));
}

/** For reading: submitted, or sent back. */
export function getForAgency(id: string): Application | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM applications WHERE id = ? AND (status = 'submitted' OR returned_at IS NOT NULL)",
    )
    .get(id) as ApplicationRow | undefined;
  return row ? toApplication(row) : null;
}

/** For changing: only while it is submitted and not yet confirmed. */
function getOpen(id: string): Application | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM applications WHERE id = ? AND status = 'submitted' AND confirmed_at IS NULL",
    )
    .get(id) as ApplicationRow | undefined;
  return row ? toApplication(row) : null;
}

export const listChanges = (applicationId: string) =>
  getDb()
    .prepare(
      `SELECT id, "by", label, before, after, created_at AS createdAt FROM changes
       WHERE application_id = ? ORDER BY id DESC`,
    )
    .all(applicationId) as Change[];

/** Comments can still be added after confirming. */
const isSubmitted = (id: string) =>
  getDb().prepare("SELECT 1 FROM applications WHERE id = ? AND status = 'submitted'").get(id) !==
  undefined;

export function addComment(applicationId: string, target: string, raw: string): boolean {
  const text = raw.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, "").trim().slice(0, MAX_COMMENT);
  if (!text || !describeTarget(target) || !isSubmitted(applicationId)) return false;
  getDb()
    .prepare(
      "INSERT INTO comments (id, application_id, target, text, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(randomUUID(), applicationId, target, text, Date.now());
  return true;
}

export function deleteComment(applicationId: string, id: string) {
  getDb().prepare("DELETE FROM comments WHERE id = ? AND application_id = ?").run(id, applicationId);
}

/** Saves the agency's edits and keeps a record of what each answer was before. */
export function saveEdits(
  applicationId: string,
  edits: unknown,
  by: "agency" | "assistant" = "agency",
): boolean {
  if (typeof edits !== "object" || edits === null) return false;
  const allowed = Object.fromEntries(Object.entries(edits).filter(([id]) => agencyMayEdit(id)));
  const db = getDb();
  return db
    .transaction(() => {
      const current = getOpen(applicationId);
      if (!current) return false;
      const next = applyChanges(current.answers, allowed);
      const changes = describeChanges(current.answers, next, Object.keys(allowed));
      for (const { label, before, after } of changes)
        recordChange(by, applicationId, label, before, after);
      db.prepare("UPDATE applications SET answers = ?, updated_at = ? WHERE id = ?").run(
        JSON.stringify(withoutFiles(next)),
        Date.now(),
        applicationId,
      );
      return true;
    })
    .immediate();
}

/**
 * Hands a submitted application back to the traveller. There must be something
 * to go on: a message now, or comments made earlier.
 */
export function sendBack(applicationId: string, message: string): "sent" | "no-message" | "not-found" {
  const db = getDb();
  return db
    .transaction(() => {
      const current = getOpen(applicationId);
      if (!current) return "not-found";
      if (!addComment(applicationId, WHOLE, message)) {
        const { count } = db
          .prepare("SELECT count(*) AS count FROM comments WHERE application_id = ?")
          .get(applicationId) as { count: number };
        if (!count) return "no-message";
      }
      const now = Date.now();
      const answers = withoutFiles(current.answers);
      db.prepare(
        `UPDATE applications
         SET status = 'draft', returned_at = ?, return_count = return_count + 1,
             before_return = ?, answers = ?, updated_at = ?
         WHERE id = ?`,
      ).run(now, JSON.stringify(answers), JSON.stringify(withoutSignature(answers)), now, applicationId);
      return "sent";
    })
    .immediate();
}

/** Approves a submitted application, or takes the approval back. */
export function setConfirmed(applicationId: string, confirmed: boolean): boolean {
  const { changes } = getDb()
    .prepare("UPDATE applications SET confirmed_at = ? WHERE id = ? AND status = 'submitted'")
    .run(confirmed ? Date.now() : null, applicationId);
  return changes > 0;
}
