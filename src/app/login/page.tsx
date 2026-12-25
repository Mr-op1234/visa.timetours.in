import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentAgency } from "@/lib/agency";
import { getCurrentTraveller } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Time Tours Visa" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 lg:grid-cols-[2fr_3fr]">
      <section className="flex flex-col justify-between gap-8 bg-teal-950 p-8 text-teal-50 lg:p-12">
        <p className="font-semibold">Time Tours</p>
        <p className="max-w-xs text-3xl leading-tight font-semibold lg:text-4xl">
          Visa applications for your trip
        </p>
      </section>
      <section className="flex justify-center px-6 py-12 lg:items-center">
        <LoginForm />
      </section>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
    </main>
  );
}

async function RedirectIfSignedIn() {
  if (await getCurrentAgency()) redirect("/agency");
  if (await getCurrentTraveller()) redirect("/");
  return null;
}
