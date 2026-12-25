import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CommentList } from "@/app/comment-list";
import { Header } from "@/app/header";
import { getApplication, getProfile, isProfileComplete } from "@/lib/applications";
import { listComments } from "@/lib/comments";
import { getCurrentTraveller } from "@/lib/session";
import { formatDate } from "@/lib/visa/answers";
import { sectionsWith } from "@/lib/visa/extra-forms";
import { ApplicationForm } from "./application-form";
import { Summary } from "./summary";

export const metadata: Metadata = { title: "Visa application | Time Tours Visa" };

export default function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  return (
    <Suspense>
      <ApplicationView params={params} />
    </Suspense>
  );
}

async function ApplicationView({ params }: Pick<PageProps<"/applications/[id]">, "params">) {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const application = getApplication(traveller.id, (await params).id);
  if (!application) notFound();
  const comments = listComments(application.id);
  const sections = sectionsWith(application.extraForms);

  return (
    <>
      <Header email={traveller.email} />
      {application.status === "draft" ? (
        <ApplicationForm
          // Restarts the form whenever newer answers arrive from the server.
          key={`${application.id}-${application.updatedAt}`}
          kind="application"
          id={application.id}
          saved={application.answers}
          savedFiles={application.files}
          extraForms={application.extraForms}
          startAtReview={application.returnedAt !== null}
          hasProfile={isProfileComplete(getProfile(traveller.id))}
          returned={application.returnedAt !== null}
          comments={comments}
        />
      ) : (
        <main className="mx-auto w-full max-w-4xl px-6 py-10 lg:px-10">
          <Link href="/" className="text-sm font-medium text-teal-800 hover:underline">
            All applications
          </Link>
          <h1 className="mt-4 text-2xl font-semibold">
            {application.confirmedAt ? "Application confirmed" : "Application submitted"}
          </h1>
          <p className="mt-2 text-slate-700">
            Sent to Time Tours on{" "}
            {formatDate(
              new Date(application.submittedAt ?? application.updatedAt).toISOString().slice(0, 10),
            )}
            . It can no longer be changed here.
          </p>
          {comments.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">Comments from Time Tours</h2>
              <CommentList comments={comments} sections={sections} />
            </section>
          )}
          <Summary
            sections={sections}
            answers={application.answers}
            files={application.files}
            noteFor={(target) => (
              <CommentList comments={comments.filter((comment) => comment.target === target)} />
            )}
          />
        </main>
      )}
    </>
  );
}
