import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/app/header";
import { getCurrentAgency } from "@/lib/agency";
import { getForAgency, listChanges } from "@/lib/agency-applications";
import { listComments } from "@/lib/comments";
import { AgencyReview } from "./agency-review";

export const metadata: Metadata = { title: "Application | Time Tours Visa" };

type Props = PageProps<"/agency/applications/[id]">;

export default function AgencyApplicationPage({ params }: Props) {
  return (
    <Suspense>
      <Application params={params} />
    </Suspense>
  );
}

async function Application({ params }: Pick<Props, "params">) {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const application = getForAgency((await params).id);
  if (!application) notFound();

  return (
    <>
      <Header email={agency.email} home="/agency" />
      <AgencyReview
        // Starts over in read-only mode when it is sent back or comes in again.
        key={`${application.id}-${application.status}`}
        application={application}
        comments={listComments(application.id)}
        changes={listChanges(application.id)}
      />
    </>
  );
}
