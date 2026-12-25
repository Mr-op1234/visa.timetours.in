import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentAgency } from "@/lib/agency";
import { listForAgency } from "@/lib/agency-applications";
import { mcpAddresses } from "@/lib/mcp/address";
import { formatTime, overview, STATUS_LABELS, statusOf, type Status } from "@/lib/visa/review";
import { ApplicationRow } from "../application-row";
import { Header } from "../header";
import { BADGE, BADGE_COLOURS, CELL, FRAME, HEAD, PINNED, TABLE } from "../table-styles";
import { AgencyTabs } from "./agency-tabs";
import { AutoRefresh } from "./auto-refresh";
import { McpAddress } from "./mcp-address";

export const metadata: Metadata = { title: "Applications | Time Tours Visa" };

export default function AgencyPage() {
  return (
    <Suspense>
      <Queue />
    </Suspense>
  );
}

const STATUS_COLOURS: Record<Status, string> = {
  review: BADGE_COLOURS.amber,
  updated: BADGE_COLOURS.sky,
  confirmed: BADGE_COLOURS.emerald,
  returned: BADGE_COLOURS.slate,
};

async function Queue() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const applications = listForAgency();
  const addresses = await mcpAddresses();

  return (
    <>
      <AutoRefresh seconds={15} />
      <Header email={agency.email} home="/agency" />
      <AgencyTabs current="/agency" />
      <main className="w-full px-6 py-8 lg:px-10">
        <h1 className="text-2xl font-semibold">Applications</h1>
        {addresses.length > 0 && <McpAddress addresses={addresses} />}

        {applications.length === 0 ? (
          <p className="mt-3 text-slate-600">
            None yet. Applications appear here as soon as travellers submit them.
          </p>
        ) : (
          <div className={`mt-5 ${FRAME}`}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={HEAD}>
                    No.
                  </th>
                  <th scope="col" className={HEAD}>
                    Name
                  </th>
                  <th scope="col" className={HEAD}>
                    Phone
                  </th>
                  <th scope="col" className={HEAD}>
                    Email
                  </th>
                  <th scope="col" className={HEAD}>
                    Travel dates
                  </th>
                  <th scope="col" className={HEAD}>
                    Submitted
                  </th>
                  <th scope="col" className={`${HEAD} ${PINNED}`}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application, index) => {
                  const row = overview(application.answers);
                  const status = statusOf(application);
                  const submitted = formatTime(application.submittedAt ?? application.updatedAt);
                  const href = `/agency/applications/${application.id}`;
                  return (
                    <ApplicationRow key={application.id} href={href}>
                      <td className={`${CELL} text-slate-500 tabular-nums`}>{index + 1}</td>
                      <td className={CELL}>
                        <Link
                          href={href}
                          title={row.name}
                          className="block max-w-44 truncate font-semibold text-teal-900 hover:underline"
                        >
                          {row.name || "Name missing"}
                        </Link>
                      </td>
                      <td className={`${CELL} tabular-nums`}>{row.mobile}</td>
                      <td className={CELL}>
                        <span title={row.email} className="block max-w-48 truncate">
                          {row.email}
                        </span>
                      </td>
                      <td className={`${CELL} tabular-nums`}>{row.shortDates}</td>
                      <td className={`${CELL} tabular-nums`}>
                        <span title={submitted}>{submitted.replace(/ \d{4},/, ",")}</span>
                      </td>
                      <td className={`${CELL} ${PINNED}`}>
                        <span className={`${BADGE} ${STATUS_COLOURS[status]}`}>
                          {STATUS_LABELS[status]}
                        </span>
                      </td>
                    </ApplicationRow>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
