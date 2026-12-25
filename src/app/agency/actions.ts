"use server";

import { getCurrentAgency } from "@/lib/agency";
import {
  addComment,
  addExtraForms,
  deleteComment,
  removeExtraForm,
  saveEdits,
  sendBack,
  setConfirmed,
} from "@/lib/agency-applications";
import { newFormSchema } from "@/lib/extra-forms";

// Server actions can be called directly by anyone, so each checks the session.

export type Result = { ok: true } | { ok: false; error: string };

const SIGNED_OUT_MESSAGE = "You've been signed out. Sign in again in another tab, then retry.";
const SIGNED_OUT: Result = { ok: false, error: SIGNED_OUT_MESSAGE };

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

export async function removeForm(applicationId: string, formId: string): Promise<Result> {
  if (!(await getCurrentAgency())) return SIGNED_OUT;
  return (await removeExtraForm(String(applicationId), String(formId)))
    ? { ok: true }
    : { ok: false, error: "Couldn't remove this form. Reload the page." };
}

/** Adds one extra form typed in by staff. The UI shows the errors as they are. */
export async function addForm(
  applicationId: string,
  form: unknown,
): Promise<{ ok: true } | { ok: false; errors: string[] }> {
  if (!(await getCurrentAgency())) return { ok: false, errors: [SIGNED_OUT_MESSAGE] };
  // Checked here too: the form comes from the browser, so it can be anything.
  const parsed = newFormSchema.safeParse(form);
  if (!parsed.success)
    return {
      ok: false,
      errors: [
        "Fill in the title and every question. A question can have up to 50 choices of 150 characters each.",
      ],
    };
  const result = addExtraForms(String(applicationId), [parsed.data]);
  return "errors" in result ? { ok: false, errors: result.errors } : { ok: true };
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
