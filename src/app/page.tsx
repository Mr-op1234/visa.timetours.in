import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { listApplications, type Application } from "@/lib/applications";
import { getCurrentTraveller } from "@/lib/session";
import { completedSections, displayAnswer } from "@/lib/visa/answers";
import { formatTime, overview } from "@/lib/visa/review";
import { SECTIONS } from "@/lib/visa/sections";
import { removeDraft, startApplication } from "./applications/actions";
import { ApplicationRow } from "./application-row";
import { Header } from "./header";
import { SubmitButton } from "./submit-button";
import { BADGE, BADGE_COLOURS, CELL, FRAME, HEAD, PINNED, TABLE } from "./table-styles";

export default function DashboardPage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

const PRIMARY = "rounded-md bg-teal-800 px-5 py-2.5 font-medium text-white hover:bg-teal-900";

async function Dashboard() {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const applications = listApplications(traveller.id);

  return (
    <>
      <Header email={traveller.email} />
      <main className="mx-auto w-full max-w-6xl px-6 py-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Your visa applications</h1>
          {applications.length > 0 && (
            <form action={startApplication}>
              <SubmitButton className={PRIMARY}>New application</SubmitButton>
            </form>
          )}
        </div>

        {applications.length === 0 ? (
          <div className="mt-8 max-w-xl">
            <p className="text-slate-700">
              Keep your passport, travel dates and address history nearby. Your answers save as you
              go, so you can stop and come back.
            </p>
            <form action={startApplication} className="mt-6">
              <SubmitButton className={PRIMARY}>Start an application</SubmitButton>
            </form>
          </div>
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
                  <Row key={application.id} number={index + 1} application={application} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}

/** What the traveller calls each state, and what they can do in it. */
function stateOf(application: Application) {
  if (application.returnedAt)
    return { label: "Needs corrections", action: "Correct", colour: BADGE_COLOURS.amber };
  if (application.status === "draft")
    return {
      label: `Draft, ${completedSections(application.answers)} of ${SECTIONS.length} done`,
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
        <Link href={href} className="font-semibold text-teal-900 hover:underline">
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
