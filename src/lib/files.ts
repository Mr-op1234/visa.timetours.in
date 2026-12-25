import "server-only";
import { randomUUID } from "node:crypto";
import { copyFile, link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordChange } from "./changes";
import { dataDir, getDb } from "./db";
import { sectionsOf } from "./extra-forms";
import {
  FILE_ERRORS,
  FILE_TYPES,
  MAX_FILES,
  typeFromName,
  type FileInfo,
  type FileType,
} from "./visa/files";
import { describeTarget, type Change } from "./visa/review";

// Uploaded files sit in data/uploads under random names, outside anything the
// web server publishes. They are only reachable through these functions, which
// always check that the visitor may see or change the application.

const filePath = (id: string) => path.join(/*turbopackIgnore: true*/ dataDir(), "uploads", id);

const isImage = (type: FileType) => type === "png" || type === "jpg";

/** The real type, from the file's contents. The name can't be trusted. */
function detectType(data: Buffer): FileType | null {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  // Office files are zip archives; the names of their parts are readable.
  if (data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    if (!data.includes("[Content_Types].xml")) return null;
    if (data.includes("xl/workbook")) return "xlsx";
    if (data.includes("word/document")) return "docx";
    return null;
  }
  // CSV has no signature: accept plain text, which has no control characters.
  const isText = !data.some((byte) => byte < 32 && byte !== 9 && byte !== 10 && byte !== 13);
  return isText ? "csv" : null;
}

function contentProblem(name: string, data: Buffer, allowed: FileType[]) {
  const claimed = typeFromName(name, allowed);
  const actual = detectType(data);
  if (!claimed || !actual || !allowed.includes(actual)) return { error: FILE_ERRORS.content };
  // Phones often save a PNG as .jpg or the reverse, which is harmless.
  if (claimed !== actual && !(isImage(claimed) && isImage(actual)))
    return { error: FILE_ERRORS.content };
  if ((actual === "xlsx" || actual === "docx") && data.includes("vbaProject.bin"))
    return { error: FILE_ERRORS.macros };
  return { type: FILE_TYPES[actual].mime };
}

const cleanName = (name: string) =>
  name.normalize("NFC").replace(/[\p{Cc}\p{Cf}\\/]/gu, "").trim().slice(-150);

/**
 * Whose request it is. Travellers reach only their own applications, and change
 * files only while it is a draft. The agency reads only submitted ones, those it
 * sent back, and profiles, and changes only submitted ones not yet confirmed.
 */
export type Visitor = { travellerId: number } | "agency";

const mayRead = (visitor: Visitor) =>
  visitor === "agency"
    ? { rule: "(a.status = 'submitted' OR a.returned_at IS NOT NULL OR a.kind = 'profile')", values: [] }
    : { rule: "a.traveller_id = ?", values: [visitor.travellerId] };

const mayChange = (visitor: Visitor) =>
  visitor === "agency"
    ? { rule: "a.status = 'submitted' AND a.confirmed_at IS NULL", values: [] }
    : { rule: "a.traveller_id = ? AND a.status = 'draft'", values: [visitor.travellerId] };

/** Drafts change freely until they are first submitted; after that it is recorded. */
function recordFileChange(
  visitor: Visitor,
  applicationId: string,
  file: FileInfo,
  what: "Added" | "Removed",
  by: Change["by"] = visitor === "agency" ? "agency" : "traveller",
) {
  const recorded = getDb()
    .prepare("SELECT 1 FROM applications WHERE id = ? AND submitted_at IS NOT NULL")
    .get(applicationId);
  if (!recorded) return;
  const label = describeTarget(sectionsOf(applicationId), file.field) ?? "Document";
  if (what === "Added") recordChange(by, applicationId, label, "", `Added ${file.name}`);
  else recordChange(by, applicationId, label, file.name, "Removed");
}

export function listFiles(applicationId: string): FileInfo[] {
  return getDb()
    .prepare(
      `SELECT id, field, name, type, size FROM files
       WHERE application_id = ? ORDER BY created_at, rowid`,
    )
    .all(applicationId) as FileInfo[];
}

export async function addFile(
  visitor: Visitor,
  applicationId: string,
  field: string,
  name: string,
  data: Buffer,
  allowed: FileType[],
): Promise<FileInfo | { error: string }> {
  const checked = contentProblem(name, data, allowed);
  if ("error" in checked) return { error: checked.error ?? FILE_ERRORS.content };
  const { type } = checked;

  const file: FileInfo = { id: randomUUID(), field, name: cleanName(name), type, size: data.length };
  await mkdir(path.dirname(filePath(file.id)), { recursive: true });
  await writeFile(filePath(file.id), data, { flag: "wx" });

  const db = getDb();
  let error: string | undefined;
  try {
    // Checked together with the insert, so parallel uploads can't pass the limit.
    error = db
      .transaction(() => {
        const { rule, values } = mayChange(visitor);
        const open = db
          .prepare(`SELECT 1 FROM applications a WHERE a.id = ? AND ${rule}`)
          .get(applicationId, ...values);
        if (!open) return FILE_ERRORS.closed;
        if (listFiles(applicationId).filter((f) => f.field === field).length >= MAX_FILES)
          return FILE_ERRORS.count;
        const now = Date.now();
        db.prepare(
          `INSERT INTO files (id, application_id, field, name, type, size, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(file.id, applicationId, field, file.name, type, file.size, now);
        db.prepare("UPDATE applications SET updated_at = ? WHERE id = ?").run(now, applicationId);
        recordFileChange(visitor, applicationId, file, "Added");
      })
      .immediate();
  } catch (cause) {
    await removeFromDisk([file.id]);
    throw cause;
  }
  if (error) {
    await removeFromDisk([file.id]);
    return { error };
  }
  return file;
}

function findFile(id: string, { rule, values }: { rule: string; values: number[] }) {
  return getDb()
    .prepare(
      `SELECT f.id, f.field, f.name, f.type, f.size, f.application_id AS applicationId
       FROM files f JOIN applications a ON a.id = f.application_id
       WHERE f.id = ? AND ${rule}`,
    )
    .get(id, ...values) as (FileInfo & { applicationId: string }) | undefined;
}

export async function readFileFor(visitor: Visitor, id: string) {
  const file = findFile(id, mayRead(visitor));
  return file ? { ...file, data: await readFile(filePath(file.id)) } : null;
}

/** Returns false if there is no such file, or this visitor may not delete it. */
export async function deleteFileFor(
  visitor: Visitor,
  id: string,
  by?: Change["by"],
): Promise<boolean> {
  const db = getDb();
  const deleted = db
    .transaction(() => {
      const file = findFile(id, mayChange(visitor));
      if (!file) return false;
      db.prepare("DELETE FROM files WHERE id = ?").run(id);
      recordFileChange(visitor, file.applicationId, file, "Removed", by);
      return true;
    })
    .immediate();
  if (deleted) await removeFromDisk([id]);
  return deleted;
}

/**
 * Gives an application its own copies of files from another of the traveller's
 * forms. Call the returned function to save them, once the application exists.
 */
export async function copyFiles(files: FileInfo[]) {
  const copies = files.map((file) => ({ ...file, from: file.id, id: randomUUID() }));
  try {
    for (const { id, from } of copies)
      // A link shares the disk space. Files never change, and deleting one
      // leaves the other, so it is as good as a copy.
      await link(filePath(from), filePath(id)).catch(() => copyFile(filePath(from), filePath(id)));
  } catch (cause) {
    await removeFromDisk(copies.map((file) => file.id));
    throw cause;
  }
  return {
    save(applicationId: string) {
      const insert = getDb().prepare(
        `INSERT INTO files (id, application_id, field, name, type, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const { id, field, name, type, size } of copies)
        insert.run(id, applicationId, field, name, type, size, Date.now());
    },
    discard: () => removeFromDisk(copies.map((file) => file.id)),
  };
}

export async function removeFromDisk(ids: string[]) {
  await Promise.all(ids.map((id) => rm(filePath(id), { force: true })));
}
