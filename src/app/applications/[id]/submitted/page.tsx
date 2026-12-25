import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/app/header";
import { getApplication } from "@/lib/applications";
import { getCurrentTraveller } from "@/lib/session";
import { Countdown } from "./countdown";

export const metadata: Metadata = { title: "Submitted | Time Tours Visa" };

type Props = PageProps<"/applications/[id]/submitted">;

/** Shown once, right after submitting. */
export default function SubmittedPage({ params }: Props) {
  return (
    <Suspense>
      <Submitted params={params} />
    </Suspense>
  );
}

async function Submitted({ params }: Pick<Props, "params">) {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const application = getApplication(traveller.id, (await params).id);
  if (application?.status !== "submitted") redirect("/");

  return (
    <>
      <Header email={traveller.email} />
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <svg
          aria-hidden
          viewBox="0 0 48 48"
          className="size-16 fill-none stroke-teal-800 stroke-[3]"
        >
          <circle cx="24" cy="24" r="21" />
          <path d="m15 24.5 6.5 6.5L34 18" />
        </svg>
        <h1 className="mt-5 text-3xl font-semibold">Submitted</h1>
        <Countdown seconds={5} />
      </main>
    </>
  );
}
