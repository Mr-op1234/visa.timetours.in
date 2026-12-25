import "server-only";
import { randomUUID } from "node:crypto";
import { recordChange } from "./changes";
import { getDb } from "./db";
import { parseForms } from "./extra-forms";
import { copyFiles, listFiles, removeFromDisk } from "./files";
import type { Traveller } from "./travellers";
import { applyChanges, completedSections, dropHidden, sectionErrors, withoutFiles } from "./visa/answers";
import type { ExtraForm } from "./visa/extra-forms";
import type { FileInfo } from "./visa/files";
import { sectionsFor, type FormKind } from "./visa/profile";
import { PROFILE_SECTIONS } from "./visa/sections";
import { agencyMayEdit, describeChanges, describeTarget } from "./visa/review";
import type { Answers, Section } from "./visa/types";

export type Application = {
  id: string;
  travellerId: number;
  /** The traveller's profile is kept as a form too, one that is never submitted. */
  kind: FormKind;
  status: "draft" | "submitted";
  answers: Answers;
  files: FileInfo[];
  /** Questions only this application has. */
  extraForms: ExtraForm[];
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
  traveller_id: number;
  kind: FormKind;
  status: Application["status"];
  answers: string;
  extra_forms: string;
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
    travellerId: row.traveller_id,
    kind: row.kind,
    status: row.status,
    answers,
    files,
    extraForms: parseForms(row.extra_forms),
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
       FROM applications a WHERE a.traveller_id = ? AND a.kind = 'application' ORDER BY a.updated_at DESC`,
    )
    .all(travellerId) as (ApplicationRow & { comments: number })[];
  return rows.map((row) => ({ ...toApplication(row), comments: row.comments }));
}

/** One of the traveller's forms: an application or their profile. */
function getForm(travellerId: number, id: string): Application | null {
  const row = getDb()
    .prepare("SELECT * FROM applications WHERE id = ? AND traveller_id = ?")
    .get(id, travellerId) as ApplicationRow | undefined;
  return row ? toApplication(row) : null;
}

export function getApplication(travellerId: number, id: string): Application | null {
  const form = getForm(travellerId, id);
  return form?.kind === "application" ? form : null;
}

export function getProfile(travellerId: number): Application | null {
  const row = getDb()
    .prepare("SELECT * FROM applications WHERE traveller_id = ? AND kind = 'profile'")
    .get(travellerId) as ApplicationRow | undefined;
  return row ? toApplication(row) : null;
}

/** Starts a form with the answers and documents another one has for the same questions. */
async function createForm(
  { id: travellerId, email }: Traveller,
  kind: FormKind,
  source: Application | null | undefined,
): Promise<string> {
  const sections = sectionsFor({ kind, extraForms: [] });
  const known = source ? dropHidden(PROFILE_SECTIONS, source.answers) : {};
  const answers = applyChanges(sections, { contactEmail: email }, known);
  const files = await copyFiles(source?.files.filter((file) => known[file.field]) ?? []);
  const id = randomUUID();
  const now = Date.now();
  const db = getDb();
  try {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO applications (id, traveller_id, kind, answers, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(id, travellerId, kind, JSON.stringify(answers), now, now);
      files.save(id);
    }).immediate();
  } catch (cause) {
    await files.discard();
    throw cause;
  }
  return id;
}

export const isProfileComplete = (profile: Application | null): profile is Application =>
  profile !== null && completedSections(PROFILE_SECTIONS, profile.answers) === PROFILE_SECTIONS.length;

/** Starts an application from the traveller's profile, or returns null if that isn't complete. */
export async function createApplication(traveller: Traveller): Promise<string | null> {
  const profile = getProfile(traveller.id);
  return isProfileComplete(profile) ? createForm(traveller, "application", profile) : null;
}

/** Starts the profile, from the latest application if they already have one. */
export async function createProfile(traveller: Traveller) {
  if (getProfile(traveller.id)) return;
  try {
    await createForm(traveller, "profile", listApplications(traveller.id)[0]);
  } catch (cause) {
    // A double click can get here twice; the second finds the profile made.
    if (!getProfile(traveller.id)) throw cause;
  }
}

/** Saves changed answers to a draft or the profile. Returns false if there is no such form. */
export function saveAnswers(travellerId: number, id: string, changes: unknown): boolean {
  const db = getDb();
  return db
    .transaction(() => {
      const current = getForm(travellerId, id);
      if (current?.status !== "draft") return false;
      const sections = sectionsFor(current);
      db.prepare("UPDATE applications SET answers = ?, updated_at = ? WHERE id = ?").run(
        JSON.stringify(withoutFiles(sections, applyChanges(sections, current.answers, changes))),
        Date.now(),
        id,
      );
      return true;
    })
    .immediate();
}

/** Copies the profile's answers and documents to where an unsent application has none. */
export async function fillBlanksFromProfile(travellerId: number, id: string): Promise<boolean> {
  const profile = getProfile(travellerId);
  const before = getApplication(travellerId, id);
  if (!isProfileComplete(profile) || before?.status !== "draft") return false;
  const known = dropHidden(PROFILE_SECTIONS, profile.answers);
  const files = await copyFiles(
    profile.files.filter((file) => known[file.field] && !before.answers[file.field]?.length),
  );
  const db = getDb();
  let saved = false;
  try {
    saved = db
      .transaction(() => {
        const current = getApplication(travellerId, id);
        // Anything saved meanwhile could clash with the copies, so start over.
        if (current?.status !== "draft" || current.updatedAt !== before.updatedAt) return false;
        const sections = sectionsFor(current);
        const blank = Object.entries(known).filter(([field]) => !current.answers[field]?.length);
        const answers = applyChanges(sections, current.answers, Object.fromEntries(blank));
        db.prepare("UPDATE applications SET answers = ?, updated_at = ? WHERE id = ?").run(
          JSON.stringify(withoutFiles(sections, answers)),
          Date.now(),
          id,
        );
        files.save(id);
        return true;
      })
      .immediate();
  } finally {
    if (!saved) await files.discard();
  }
  return saved;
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
      const sections = sectionsFor(current);
      const answers = dropHidden(sections, current.answers);
      if (sections.some((s) => Object.keys(sectionErrors(s, answers)).length))
        return "incomplete";
      // Like other answers, files for questions that no longer apply are dropped.
      unused = current.files.filter((file) => !answers[file.field]);
      for (const file of unused) db.prepare("DELETE FROM files WHERE id = ?").run(file.id);
      if (current.returnedAt) recordCorrections(id, sections, answers, unused);
      const now = Date.now();
      db.prepare(
        `UPDATE applications
         SET status = 'submitted', answers = ?, updated_at = ?, submitted_at = ?,
             returned_at = NULL, before_return = NULL
         WHERE id = ?`,
      ).run(JSON.stringify(withoutFiles(sections, answers)), now, now, id);
      return "submitted";
    })
    .immediate();
  await removeFromDisk(unused.map((file) => file.id));
  return result;
}

/** Notes what the traveller changed since the agency sent the application back. */
function recordCorrections(
  id: string,
  sections: Section[],
  answers: Answers,
  removed: FileInfo[],
) {
  const { before_return } = getDb()
    .prepare("SELECT before_return FROM applications WHERE id = ?")
    .get(id) as { before_return: string | null };
  const before = JSON.parse(before_return ?? "{}") as Answers;
  const ids = [...new Set([...Object.keys(before), ...Object.keys(answers)])].filter((field) =>
    agencyMayEdit(sections, field),
  );
  for (const change of describeChanges(sections, before, answers, ids))
    recordChange("traveller", id, change.label, change.before, change.after);
  for (const file of removed)
    recordChange(
      "traveller",
      id,
      describeTarget(sections, file.field) ?? "Document",
      file.name,
      "Removed",
    );
}

/** Only for drafts that were never submitted. */
export async function deleteDraft(travellerId: number, id: string) {
  const files = listFiles(id);
  const { changes } = getDb()
    .prepare("DELETE FROM applications WHERE id = ? AND traveller_id = ? AND kind = 'application' AND submitted_at IS NULL")
    .run(id, travellerId);
  if (changes) await removeFromDisk(files.map((file) => file.id));
}
