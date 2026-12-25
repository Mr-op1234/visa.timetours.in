import "server-only";
import { randomUUID } from "node:crypto";
import { recordChange } from "./changes";
import { getDb } from "./db";
import { listFiles, removeFromDisk } from "./files";
import { applyChanges, dropHidden, sectionErrors, withoutFiles } from "./visa/answers";
import type { FileInfo } from "./visa/files";
import { agencyMayEdit, describeChanges, describeTarget } from "./visa/review";
import { SECTIONS } from "./visa/sections";
import type { Answers } from "./visa/types";

export type Application = {
  id: string;
  status: "draft" | "submitted";
  answers: Answers;
  files: FileInfo[];
  updatedAt: number;
  submittedAt: number | null;
  /** Set while it is back with the traveller for corrections. */
  returnedAt: number | null;
  returnCount: number;
  /** Set once the agency has approved it. It is locked from then on. */
  confirmedAt: number | null;
};

export type ApplicationRow = {
  id: string;
  status: Application["status"];
  answers: string;
  updated_at: number;
  submitted_at: number | null;
  returned_at: number | null;
  before_return: string | null;
  return_count: number;
  confirmed_at: number | null;
};

export function toApplication(row: ApplicationRow): Application {
  const files = listFiles(row.id);
  const answers = JSON.parse(row.answers) as Answers;
  for (const { id, field } of files) answers[field] = [...((answers[field] as string[]) ?? []), id];
  return {
    id: row.id,
    status: row.status,
    answers,
    files,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    returnedAt: row.returned_at,
    returnCount: row.return_count,
    confirmedAt: row.confirmed_at,
  };
}

// Every function takes the traveller's id, and every query filters on it, so
// one traveller can never reach another's application.

/** `comments` counts what the agency has written on each. */
export function listApplications(travellerId: number): (Application & { comments: number })[] {
  const rows = getDb()
    .prepare(
      `SELECT a.*, (SELECT count(*) FROM comments c WHERE c.application_id = a.id) AS comments
       FROM applications a WHERE a.traveller_id = ? ORDER BY a.updated_at DESC`,
    )
    .all(travellerId) as (ApplicationRow & { comments: number })[];
  return rows.map((row) => ({ ...toApplication(row), comments: row.comments }));
}

export function getApplication(travellerId: number, id: string): Application | null {
  const row = getDb()
    .prepare("SELECT * FROM applications WHERE id = ? AND traveller_id = ?")
    .get(id, travellerId) as ApplicationRow | undefined;
  return row ? toApplication(row) : null;
}

export function createApplication(travellerId: number, answers: Answers): string {
  const id = randomUUID();
  const now = Date.now();
  getDb()
    .prepare(
      `INSERT INTO applications (id, traveller_id, answers, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(id, travellerId, JSON.stringify(applyChanges({}, answers)), now, now);
  return id;
}

/** Saves changed answers to a draft. Returns false if there is no such draft. */
export function saveAnswers(travellerId: number, id: string, changes: unknown): boolean {
  const db = getDb();
  return db
    .transaction(() => {
      const current = getApplication(travellerId, id);
      if (current?.status !== "draft") return false;
      db.prepare("UPDATE applications SET answers = ?, updated_at = ? WHERE id = ?").run(
        JSON.stringify(withoutFiles(applyChanges(current.answers, changes))),
        Date.now(),
        id,
      );
      return true;
    })
    .immediate();
}

export async function submitApplication(
  travellerId: number,
  id: string,
): Promise<"submitted" | "incomplete" | "not-found"> {
  const db = getDb();
  let unused: FileInfo[] = [];
  const result = db
    .transaction(() => {
      const current = getApplication(travellerId, id);
      if (current?.status !== "draft") return "not-found";
      const answers = dropHidden(current.answers);
      if (SECTIONS.some((s) => Object.keys(sectionErrors(s, answers)).length))
        return "incomplete";
      // Like other answers, files for questions that no longer apply are dropped.
      unused = current.files.filter((file) => !answers[file.field]);
      for (const file of unused) db.prepare("DELETE FROM files WHERE id = ?").run(file.id);
      if (current.returnedAt) recordCorrections(id, answers, unused);
      const now = Date.now();
      db.prepare(
        `UPDATE applications
         SET status = 'submitted', answers = ?, updated_at = ?, submitted_at = ?,
             returned_at = NULL, before_return = NULL
         WHERE id = ?`,
      ).run(JSON.stringify(withoutFiles(answers)), now, now, id);
      return "submitted";
    })
    .immediate();
  await removeFromDisk(unused.map((file) => file.id));
  return result;
}

/** Notes what the traveller changed since the agency sent the application back. */
function recordCorrections(id: string, answers: Answers, removed: FileInfo[]) {
  const { before_return } = getDb()
    .prepare("SELECT before_return FROM applications WHERE id = ?")
    .get(id) as { before_return: string | null };
  const before = JSON.parse(before_return ?? "{}") as Answers;
  const ids = [...new Set([...Object.keys(before), ...Object.keys(answers)])].filter(agencyMayEdit);
  for (const change of describeChanges(before, answers, ids))
    recordChange("traveller", id, change.label, change.before, change.after);
  for (const file of removed)
    recordChange("traveller", id, describeTarget(file.field) ?? "Document", file.name, "Removed");
}

/** Only for drafts that were never submitted. */
export async function deleteDraft(travellerId: number, id: string) {
  const files = listFiles(id);
  const { changes } = getDb()
    .prepare("DELETE FROM applications WHERE id = ? AND traveller_id = ? AND submitted_at IS NULL")
    .run(id, travellerId);
  if (changes) await removeFromDisk(files.map((file) => file.id));
}
