"use server";

import { getCurrentAgency } from "@/lib/agency";
import { addComment, deleteComment, saveEdits, sendBack, setConfirmed } from "@/lib/agency-applications";

// Server actions can be called directly by anyone, so each checks the session.

export type Result = { ok: true } | { ok: false; error: string };

const SIGNED_OUT: Result = { ok: false, error: "You've been signed out. Sign in again in another tab, then retry." };

export async function postComment(applicationId: string, target: string, text: string): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  return addComment(String(applicationId), String(target), String(text))
    ? { ok: true }
    : { ok: false, error: "Couldn't add this comment." };
}

export async function removeComment(applicationId: string, id: string): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  deleteComment(String(applicationId), String(id));
  return { ok: true };
}

export async function saveChanges(applicationId: string, edits: unknown): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  return saveEdits(String(applicationId), edits)
    ? { ok: true }
    : { ok: false, error: "Couldn't save these changes." };
}

export async function returnToTraveller(applicationId: string, message: string): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  const result = sendBack(String(applicationId), String(message));
  if (result === "sent") return { ok: true };
  return {
    ok: false,
    error:
      result === "no-message"
        ? "Write what the traveller should correct."
        : "This application isn't in the queue any more. Reload the page.",
  };
}

export async function confirmApplication(
  applicationId: string,
  confirmed: boolean,
): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  return setConfirmed(String(applicationId), confirmed === true)
    ? { ok: true }
    : { ok: false, error: "This application isn't in the queue any more. Reload the page." };
}
