import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, isProfileComplete } from "@/lib/applications";
import { getCurrentTraveller } from "@/lib/session";
import { ApplicationForm } from "../applications/[id]/application-form";
import { Header } from "../header";

export const metadata: Metadata = { title: "Your profile | Time Tours Visa" };

export default function ProfilePage() {
  return (
    <Suspense>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const traveller = await getCurrentTraveller();
  if (!traveller) redirect("/login");
  const profile = getProfile(traveller.id);
  if (!profile) redirect("/");

  return (
    <>
      <Header email={traveller.email} />
      <ApplicationForm
        // Restarts the form whenever newer answers arrive from the server.
        key={`${profile.id}-${profile.updatedAt}`}
        kind="profile"
        id={profile.id}
        saved={profile.answers}
        savedFiles={profile.files}
        extraForms={profile.extraForms}
        startAtReview={isProfileComplete(profile)}
        hasProfile
        returned={false}
        comments={[]}
      />
    </>
  );
}
