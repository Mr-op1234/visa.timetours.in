import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ApplicationRow } from "@/app/application-row";
import { Header } from "@/app/header";
import { CELL, FRAME, HEAD, PINNED, TABLE } from "@/app/table-styles";
import { getCurrentAgency } from "@/lib/agency";
import { listClients } from "@/lib/clients";
import { formatTime, overview } from "@/lib/visa/review";
import { AgencyTabs } from "../agency-tabs";
import { AutoRefresh } from "../auto-refresh";
import { ProfileBadge } from "./profile-badge";

export const metadata: Metadata = { title: "Clients | Time Tours Visa" };

export default function ClientsPage() {
  return (
    <Suspense>
      <Clients />
    </Suspense>
  );
}

async function Clients() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const clients = listClients();

  return (
    <>
      <AutoRefresh seconds={15} />
      <Header email={agency.email} home="/agency" />
      <AgencyTabs current="/agency/clients" />
      <main className="w-full px-6 py-8 lg:px-10">
        <h1 className="text-2xl font-semibold">Clients</h1>
        <p className="mt-1 text-slate-600">
          Everyone with an account, newest first.
        </p>

        {clients.length === 0 ? (
          <p className="mt-5 text-slate-600">No one has signed up yet.</p>
        ) : (
          <div className={`mt-5 ${FRAME}`}>
            <table className={TABLE}>
              <thead>
                <tr>
                  {[
                    "No.",
                    "Name",
                    "Phone",
                    "Account email",
                    "Account created",
                    "Applications",
                  ].map((title) => (
                    <th key={title} scope="col" className={HEAD}>
                      {title}
                    </th>
                  ))}
                  <th scope="col" className={`${HEAD} ${PINNED}`}>
                    Profile
                  </th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client, index) => {
                  const { name, mobile } = overview(
                    client.profile?.answers ?? {},
                  );
                  const href = `/agency/clients/${client.id}`;
                  return (
                    <ApplicationRow key={client.id} href={href}>
                      <td className={`${CELL} text-slate-500 tabular-nums`}>
                        {index + 1}
                      </td>
                      <td className={CELL}>
                        <Link
                          href={href}
                          title={name}
                          className="block max-w-44 truncate font-semibold text-teal-900 hover:underline"
                        >
                          {name || "No name yet"}
                        </Link>
                      </td>
                      <td className={`${CELL} tabular-nums`}>{mobile}</td>
                      <td className={CELL}>
                        <span
                          title={client.email}
                          className="block max-w-56 truncate"
                        >
                          {client.email}
                        </span>
                      </td>
                      <td className={`${CELL} tabular-nums`}>
                        {formatTime(client.createdAt)}
                      </td>
                      <td className={`${CELL} tabular-nums`}>
                        {client.applications.length}
                      </td>
                      <td className={`${CELL} ${PINNED}`}>
                        <ProfileBadge client={client} />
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
