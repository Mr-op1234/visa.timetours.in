import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Summary } from "@/app/applications/[id]/summary";
import { Header } from "@/app/header";
import { getCurrentAgency } from "@/lib/agency";
import { getClient } from "@/lib/clients";
import { PROFILE_SECTIONS } from "@/lib/visa/sections";
import {
  formatTime,
  overview,
  STATUS_LABELS,
  statusOf,
} from "@/lib/visa/review";
import { AgencyTabs } from "../../agency-tabs";
import { ProfileBadge } from "../profile-badge";

export const metadata: Metadata = { title: "Client | Time Tours Visa" };

type Props = PageProps<"/agency/clients/[id]">;

export default function ClientPage({ params }: Props) {
  return (
    <Suspense>
      <ClientDetails params={params} />
    </Suspense>
  );
}

async function ClientDetails({ params }: Pick<Props, "params">) {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const client = getClient(Number((await params).id));
  if (!client) notFound();
  const { profile, applications } = client;

  return (
    <>
      <Header email={agency.email} home="/agency" />
      <AgencyTabs current="/agency/clients" />
      <main className="mx-auto w-full max-w-6xl px-6 pt-8 pb-16 lg:px-10">
        <h1 className="text-3xl font-semibold break-words">
          {overview(profile?.answers ?? {}).name || client.email}
        </h1>
        <p className="mt-2 break-words text-slate-600">
          {client.email}
          <br />
          Account created {formatTime(client.createdAt)}
          {profile && (
            <>
              <br />
              Profile last updated {formatTime(profile.updatedAt)}
            </>
          )}
        </p>
        <p className="mt-3 text-sm">
          <span className="mr-2 text-slate-600">Profile</span>
          <ProfileBadge client={client} />
        </p>

        <h2 className="mt-8 text-lg font-semibold">Applications</h2>
        {applications.length ? (
          <ul className="mt-2 space-y-1">
            {applications.map((application) => (
              <li key={application.id}>
                <Link
                  href={`/agency/applications/${application.id}`}
                  className="font-medium text-teal-800 hover:underline"
                >
                  {overview(application.answers).trip || "Visa application"}
                </Link>{" "}
                <span className="text-slate-600">
                  {STATUS_LABELS[statusOf(application)]}, submitted{" "}
                  {formatTime(application.submittedAt ?? application.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-slate-600">None submitted yet.</p>
        )}

        {profile ? (
          <div className="mt-10 grid gap-x-10 border-t border-slate-200 pt-8 md:grid-cols-[14rem_minmax(0,1fr)]">
            <nav
              aria-label="Profile sections"
              className="hidden self-start md:sticky md:top-6 md:block"
            >
              <ul className="space-y-0.5">
                {PROFILE_SECTIONS.map(({ id, title }) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="block rounded-md px-3 py-2 text-slate-800 hover:bg-slate-100"
                    >
                      {title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="min-w-0 [&>section:first-child]:mt-0">
              <Summary
                sections={PROFILE_SECTIONS}
                answers={profile.answers}
                files={profile.files}
              />
            </div>
          </div>
        ) : (
          <p className="mt-8 border-t border-slate-200 pt-8 text-slate-600">
            This client hasn&apos;t started their profile yet.
          </p>
        )}
      </main>
    </>
  );
}
