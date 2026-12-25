"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createApplication,
  createProfile,
  deleteDraft,
  fillBlanksFromProfile,
  saveAnswers,
  submitApplication,
} from "@/lib/applications";
import { getCurrentTraveller } from "@/lib/session";

// Server actions can be called directly by anyone, so each one checks the
// session itself.

export type SaveResult = { ok: true } | { ok: false; error: string };

const SIGNED_OUT = "You've been signed out. Sign in again in another tab, then retry.";

export async function startApplication() {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const id = await createApplication(traveller);
  redirect(id ? `/applications/${id}` : "/profile");
}

export async function startProfile() {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  await createProfile(traveller);
  redirect("/profile");
}

export async function removeDraft(id: string) {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  await deleteDraft(traveller.id, String(id));
  redirect("/");
}

export async function saveDraft(id: string, changes: unknown): Promise<SaveResult> {
  const traveller = await getCurrentTraveller();
  if (!traveller) return { ok: false, error: SIGNED_OUT };
  return saveAnswers(traveller.id, String(id), changes)
    ? { ok: true }
    : { ok: false, error: "This application can no longer be edited." };
}

export async function fillFromProfile(id: string): Promise<SaveResult> {
  const traveller = await getCurrentTraveller();
  if (!traveller) return { ok: false, error: SIGNED_OUT };
  return (await fillBlanksFromProfile(traveller.id, String(id)))
    ? { ok: true }
    : { ok: false, error: "Couldn't copy your profile. Reload the page and try again." };
}

export async function submit(id: string): Promise<SaveResult> {
  const traveller = await getCurrentTraveller();
  if (!traveller) return { ok: false, error: SIGNED_OUT };
  const result = await submitApplication(traveller.id, String(id));
  if (result === "submitted") {
    // Without this the browser shows its stored copy, which is still the form.
    revalidatePath(`/applications/${id}`);
    redirect(`/applications/${id}/submitted`);
  }
  return {
    ok: false,
    error:
      result === "incomplete"
        ? "Some answers still need attention. Reload the page to see them."
        : "This application has already been submitted or deleted.",
  };
}
