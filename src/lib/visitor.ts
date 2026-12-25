import "server-only";
import { getCurrentAgency } from "./agency";
import type { Visitor } from "./files";
import { getCurrentTraveller } from "./session";

/** Who is signed in, for routes that both travellers and the agency use. */
export async function getVisitor(): Promise<Visitor | null> {
  if (await getCurrentAgency()) return "agency";
  const traveller = await getCurrentTraveller();
  return traveller && { travellerId: traveller.id };
}
