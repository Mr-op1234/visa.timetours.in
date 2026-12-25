"use server";

import { redirect } from "next/navigation";
import {
  checkAgencyPassword,
  endAgencySession,
  isAgencyEmail,
  startAgencySession,
} from "@/lib/agency";
import { loginAttempt, TOO_MANY_ATTEMPTS } from "@/lib/login-limit";
import { endSession, startSession } from "@/lib/session";
import { checkTraveller, createTraveller } from "@/lib/travellers";

export type FormState = { error?: string; email?: string };

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;

function readForm(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function signIn(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = readForm(formData);
  if (!email || !password) {
    return { email, error: "Enter your email and password." };
  }
  const attempt = await loginAttempt(email);
  if (attempt.blocked) return { email, error: TOO_MANY_ATTEMPTS };

  const wrong = { email, error: "That email and password don't match an account." };
  if (password.length > MAX_PASSWORD) return wrong;

  // Signing in as one kind of user ends any session as the other.
  if (isAgencyEmail(email)) {
    if (!checkAgencyPassword(password)) return wrong;
    attempt.succeeded();
    await endSession();
    await startAgencySession();
    redirect("/agency");
  }

  const traveller = await checkTraveller(email, password);
  if (!traveller) return wrong;
  attempt.succeeded();
  await endAgencySession();
  await startSession(traveller.id);
  redirect("/");
}

export async function signUp(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { email, password } = readForm(formData);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { email, error: "Enter a full email address, like name@example.com." };
  }
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return {
      email,
      error: `Use a password of ${MIN_PASSWORD} to ${MAX_PASSWORD} characters.`,
    };
  }
  const traveller = isAgencyEmail(email) ? null : await createTraveller(email, password);
  if (!traveller) {
    return { email, error: "This email already has an account. Sign in instead." };
  }
  await endAgencySession();
  await startSession(traveller.id);
  redirect("/");
}

export async function signOut() {
  await endSession();
  await endAgencySession();
  redirect("/login");
}
