import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  getProfile,
  isProfileComplete,
  listApplications,
  type Application,
} from "@/lib/applications";
import { getCurrentTraveller } from "@/lib/session";
import { completedSections, displayAnswer } from "@/lib/visa/answers";
import { sectionsWith } from "@/lib/visa/extra-forms";
import { isFromProfile, PROFILE_SECTIONS } from "@/lib/visa/sections";
import { formatTime, overview } from "@/lib/visa/review";
import {
  removeDraft,
  startApplication,
  startProfile,
} from "./applications/actions";
import { ApplicationRow } from "./application-row";
import { Header } from "./header";
import { SubmitButton } from "./submit-button";
import {
  BADGE,
  BADGE_COLOURS,
  CELL,
  FRAME,
  HEAD,
  PINNED,
  TABLE,
} from "./table-styles";

export default function DashboardPage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

const PRIMARY =
  "rounded-md bg-teal-800 px-5 py-2.5 font-medium text-white hover:bg-teal-900";

async function Dashboard() {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const applications = listApplications(traveller.id);
  const profile = getProfile(traveller.id);
  const complete = isProfileComplete(profile);

  return (
    <>
      <Header email={traveller.email} />
      <main className="mx-auto w-full max-w-6xl px-6 py-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Your visa applications</h1>
          {complete && applications.length > 0 && (
            <form action={startApplication}>
              <SubmitButton className={PRIMARY}>New application</SubmitButton>
            </form>
          )}
        </div>

        <ProfileCard profile={profile} complete={complete} />

        {applications.length === 0 ? (
          complete && (
            <div className="mt-8 max-w-xl">
              <p className="text-slate-700">
                Your profile details are filled in for you, so you only add what
                this trip needs. Keep your travel dates and bookings nearby.
              </p>
              <form action={startApplication} className="mt-6">
                <SubmitButton className={PRIMARY}>
                  Start an application
                </SubmitButton>
              </form>
            </div>
          )
        ) : (
          <div className={`mt-6 ${FRAME}`}>
            <table className={TABLE}>
              <thead>
                <tr>
                  {[
                    "No.",
                    "Destination",
                    "Visa",
                    "Travel dates",
                    "Last updated",
                    "Comments",
                    "Action",
                  ].map((title) => (
                    <th key={title} scope="col" className={HEAD}>
                      {title}
                    </th>
                  ))}
                  <th scope="col" className={`${HEAD} ${PINNED}`}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application, index) => (
                  <Row
                    key={application.id}
                    number={index + 1}
                    application={application}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}

/** The personal profile, which must be complete before applying for a visa. */
function ProfileCard({
  profile,
  complete,
}: {
  profile: Application | null;
  complete: boolean;
}) {
  if (!profile)
    return (
      <section className="mt-8 max-w-xl">
        <h2 className="text-lg font-semibold">First, create your profile</h2>
        <p className="mt-2 text-slate-700">
          Fill in your personal details once and we copy them into every visa
          application. Keep your passport, address history and bank statements
          nearby. Your answers save as you go, so you can stop and come back.
        </p>
        <form action={startProfile} className="mt-6">
          <SubmitButton className={PRIMARY}>Create your profile</SubmitButton>
        </form>
      </section>
    );

  const { name } = overview(profile.answers);
  return (
    <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-300 px-5 py-4">
      <div>
        <h2 className="font-semibold">Your profile{name && `: ${name}`}</h2>
        <p className="mt-0.5 text-sm text-slate-600">
          {complete
            ? `Complete. Last updated ${formatTime(profile.updatedAt)}.`
            : `${completedSections(PROFILE_SECTIONS, profile.answers)} of ${PROFILE_SECTIONS.length} sections done. Complete it to start a new visa application.`}
        </p>
      </div>
      <Link
        href="/profile"
        className={
          complete
            ? "rounded-md border border-slate-400 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            : PRIMARY
        }
      >
        {complete ? "View or edit" : "Continue"}
      </Link>
    </section>
  );
}

/** What the traveller calls each state, and what they can do in it. */
function stateOf(application: Application) {
  if (application.returnedAt)
    return {
      label: "Needs corrections",
      action: "Correct",
      colour: BADGE_COLOURS.amber,
    };
  // What came from the profile is already filled in, so only the trip counts.
  const sections = sectionsWith(application.extraForms).filter((s) => !isFromProfile(s));
  if (application.status === "draft")
    return {
      label: `Draft, ${completedSections(sections, application.answers)} of ${sections.length} done`,
      action: "Continue",
      colour: BADGE_COLOURS.slate,
    };
  return application.confirmedAt
    ? { label: "Confirmed", action: "View", colour: BADGE_COLOURS.emerald }
    : { label: "Submitted", action: "View", colour: BADGE_COLOURS.sky };
}

function Row({
  number,
  application,
}: {
  number: number;
  application: Application & { comments: number };
}) {
  const { id, answers } = application;
  const { label, action, colour } = stateOf(application);
  const href = `/applications/${id}`;
  const neverSubmitted = application.submittedAt === null;
  const time = formatTime(
    application.confirmedAt ??
      application.returnedAt ??
      (application.status === "submitted" ? application.submittedAt : null) ??
      application.updatedAt,
  );

  return (
    <ApplicationRow href={href}>
      <td className={`${CELL} text-slate-500 tabular-nums`}>{number}</td>
      <td className={CELL}>
        <Link
          href={href}
          className="font-semibold text-teal-900 hover:underline"
        >
          {displayAnswer(answers, "destination") || "Not chosen yet"}
        </Link>
      </td>
      <td className={CELL}>{displayAnswer(answers, "visaType")}</td>
      <td className={`${CELL} tabular-nums`}>{overview(answers).shortDates}</td>
      <td className={`${CELL} tabular-nums`}>{time}</td>
      <td
        className={`${CELL} tabular-nums ${application.comments ? "font-semibold text-amber-800" : "text-slate-500"}`}
      >
        {application.comments}
      </td>
      <td className={CELL}>
        <div className="flex gap-4 font-medium">
          <Link href={href} className="text-teal-800 hover:underline">
            {action}
          </Link>
          {neverSubmitted && (
            <form action={removeDraft.bind(null, id)}>
              <SubmitButton
                className="text-red-700 hover:underline"
                confirm="Delete this draft? Its answers can't be recovered."
              >
                Delete
              </SubmitButton>
            </form>
          )}
        </div>
      </td>
      <td className={`${CELL} ${PINNED}`}>
        <span className={`${BADGE} ${colour}`}>{label}</span>
      </td>
    </ApplicationRow>
  );
}
