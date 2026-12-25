import "server-only";
import { listForTraveller } from "./agency-applications";
import {
  toApplication,
  type Application,
  type ApplicationRow,
} from "./applications";
import { getDb } from "./db";
import { completedSections } from "./visa/answers";
import { PROFILE_SECTIONS } from "./visa/sections";

// Everyone with an account, for the agency. Unlike unsent applications, profiles
// can be read while they are being filled in, and the traveller is told so.
// Callers must check getCurrentAgency().

export type Client = {
  id: number;
  email: string;
  createdAt: number;
  profile: Application | null;
  /** How many of the profile's sections are complete. */
  done: number;
  /** Those the agency can see: submitted, or sent back. Oldest first. */
  applications: Application[];
};

type TravellerRow = { id: number; email: string; created_at: number };

function toClient(row: TravellerRow): Client {
  const saved = getDb()
    .prepare(
      "SELECT * FROM applications WHERE traveller_id = ? AND kind = 'profile'",
    )
    .get(row.id) as ApplicationRow | undefined;
  const profile = saved ? toApplication(saved) : null;
  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    profile,
    done: profile ? completedSections(PROFILE_SECTIONS, profile.answers) : 0,
    applications: listForTraveller(row.id),
  };
}

/** Newest accounts first. */
export const listClients = (): Client[] =>
  (
    getDb()
      .prepare(
        "SELECT id, email, created_at FROM travellers ORDER BY created_at DESC, id DESC",
      )
      .all() as TravellerRow[]
  ).map(toClient);

export function getClient(id: number): Client | null {
  if (!Number.isSafeInteger(id)) return null;
  const row = getDb()
    .prepare("SELECT id, email, created_at FROM travellers WHERE id = ?")
    .get(id) as TravellerRow | undefined;
  return row ? toClient(row) : null;
}

export type ProfileState = "complete" | "in_progress" | "not_started";

export const profileState = ({ profile, done }: Client): ProfileState =>
  !profile
    ? "not_started"
    : done === PROFILE_SECTIONS.length
      ? "complete"
      : "in_progress";
