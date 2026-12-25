import "server-only";
import { getDb } from "./db";
import type { Comment } from "./visa/review";

/**
 * The agency's comments on an application. The agency and the traveller who
 * owns it may see them; callers must have checked that first.
 */
export const listComments = (applicationId: string) =>
  getDb()
    .prepare(
      `SELECT id, target, text, created_at AS createdAt FROM comments
       WHERE application_id = ? ORDER BY created_at, rowid`,
    )
    .all(applicationId) as Comment[];
