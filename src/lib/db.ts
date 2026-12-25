import "server-only";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";

// The only file that opens the database. Everything else goes through getDb().
const globalForDb = globalThis as unknown as { visaDb?: Database.Database };

const databaseFile = () =>
  process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "visa.db");

/** The folder holding the database and uploaded files. */
export const dataDir = () => path.dirname(databaseFile());

function open() {
  const file = databaseFile();
  mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS travellers (
      id            INTEGER PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at    INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash   TEXT PRIMARY KEY,
      traveller_id INTEGER NOT NULL REFERENCES travellers(id) ON DELETE CASCADE,
      expires_at   INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agency_sessions (
      token_hash TEXT PRIMARY KEY,
      login_id   TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS applications (
      id           TEXT PRIMARY KEY,
      traveller_id INTEGER NOT NULL REFERENCES travellers(id) ON DELETE CASCADE,
      status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
      answers      TEXT NOT NULL DEFAULT '{}',
      created_at   INTEGER NOT NULL,
      updated_at   INTEGER NOT NULL,
      submitted_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS files (
      id             TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      field          TEXT NOT NULL,
      name           TEXT NOT NULL,
      type           TEXT NOT NULL,
      size           INTEGER NOT NULL,
      created_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS files_by_application ON files (application_id);
    CREATE TABLE IF NOT EXISTS comments (
      id             TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      target         TEXT NOT NULL,
      text           TEXT NOT NULL,
      created_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS comments_by_application ON comments (application_id);
    CREATE TABLE IF NOT EXISTS changes (
      id             INTEGER PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      label          TEXT NOT NULL,
      before         TEXT NOT NULL,
      after          TEXT NOT NULL,
      created_at     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS changes_by_application ON changes (application_id);
    CREATE TABLE IF NOT EXISTS place_lookups (
      query      TEXT PRIMARY KEY,
      result     TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS applications_by_traveller
      ON applications (traveller_id, updated_at DESC);
  `);
  // Set while an application is back with the traveller for corrections. It is
  // then a draft again; before_return holds the answers as they were sent back.
  addColumn(db, "applications", "returned_at", "INTEGER");
  addColumn(db, "applications", "before_return", "TEXT");
  addColumn(db, "applications", "return_count", "INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "applications", "confirmed_at", "INTEGER");
  // Questions only this application has, as JSON. See visa/extra-forms.ts.
  addColumn(db, "applications", "extra_forms", "TEXT NOT NULL DEFAULT '[]'");
  // A traveller's profile is a form like an application, only never submitted, so
  // it is kept here too. Everything that lists applications leaves it out.
  addColumn(db, "applications", "kind", "TEXT NOT NULL DEFAULT 'application'");
  db.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS one_profile_each
     ON applications (traveller_id) WHERE kind = 'profile'`,
  );
  addColumn(db, "changes", "by", "TEXT NOT NULL DEFAULT 'agency'");
  return db;
}

function addColumn(db: Database.Database, table: string, column: string, definition: string) {
  const columns = db.pragma(`table_info(${table})`) as { name: string }[];
  if (!columns.some(({ name }) => name === column))
    db.exec(`ALTER TABLE ${table} ADD COLUMN "${column}" ${definition}`);
}

export function getDb() {
  // Kept on globalThis so hot reload in development reuses one connection.
  return (globalForDb.visaDb ??= open());
}
