import { BADGE, BADGE_COLOURS } from "@/app/table-styles";
import { profileState, type Client } from "@/lib/clients";
import { PROFILE_SECTIONS } from "@/lib/visa/sections";

const COLOURS = {
  complete: BADGE_COLOURS.emerald,
  in_progress: BADGE_COLOURS.amber,
  not_started: BADGE_COLOURS.slate,
};

/** How far a client is with their profile. */
export function ProfileBadge({ client }: { client: Client }) {
  const state = profileState(client);
  return (
    <span className={`${BADGE} ${COLOURS[state]}`}>
      {state === "complete"
        ? "Complete"
        : state === "not_started"
          ? "Not started"
          : `${client.done} of ${PROFILE_SECTIONS.length} done`}
    </span>
  );
}
