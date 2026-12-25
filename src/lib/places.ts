import "server-only";
import { getDb } from "./db";
import { COUNTRIES } from "./visa/countries";

// Finds the state and country of a place with OpenStreetMap's Nominatim.
// Its rules: at most one request a second, keep results, no search-as-you-type,
// show credit, send no personal data. Only the place name leaves this server.
// https://operations.osmfoundation.org/policies/nominatim/

export type Place = { state: string; country: string };
export type PlaceQuery = { city?: string; state?: string; country?: string };

const SERVER = process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org";
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;
const SPACING_MS = 1100;
const MAX_WAIT_MS = 5000;

const codes = new Set(COUNTRIES.map(([code]) => code));

/** Territories that OpenStreetMap files under another country. */
const TERRITORIES = new Set(["CN-HK", "CN-MO", "US-PR", "US-GU", "US-VI", "US-AS", "US-MP"]);

const schedule = globalThis as unknown as { nextPlaceRequest?: number };

async function waitForTurn() {
  const now = Date.now();
  const at = Math.max(now, schedule.nextPlaceRequest ?? 0);
  if (at - now > MAX_WAIT_MS) throw new Error("Place lookup is busy");
  schedule.nextPlaceRequest = at + SPACING_MS;
  await new Promise((resolve) => setTimeout(resolve, at - now));
}

function toPlace(address: Record<string, string | undefined>): Place | null {
  const region = [address["ISO3166-2-lvl3"], address["ISO3166-2-lvl4"]].find(
    (code) => code && TERRITORIES.has(code),
  );
  if (region) return { state: "", country: region.slice(3) };
  const country = address.country_code?.toUpperCase() ?? "";
  if (!codes.has(country)) return null;
  return { state: address.state ?? address.province ?? address.region ?? "", country };
}

/** Best match first, without repeats. Throws if the service can't be reached. */
export async function findPlaces({ city, state, country }: PlaceQuery): Promise<Place[]> {
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    limit: "8",
    "accept-language": "en",
  });
  if (city) params.set("city", city.toLowerCase());
  else if (state) {
    params.set("q", state.toLowerCase());
    params.set("featureType", "state");
  } else return [];
  if (country && codes.has(country)) params.set("countrycodes", country.toLowerCase());

  const db = getDb();
  const key = params.toString();
  const known = db
    .prepare("SELECT result FROM place_lookups WHERE query = ? AND created_at > ?")
    .get(key, Date.now() - KEEP_MS) as { result: string } | undefined;
  if (known) return JSON.parse(known.result) as Place[];

  await waitForTurn();
  const response = await fetch(`${SERVER}/search?${key}`, {
    headers: { "User-Agent": "visa-form/1.0" },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`Place lookup failed: ${response.status}`);

  const found = (await response.json()) as { address?: Record<string, string> }[];
  const places: Place[] = [];
  for (const { address } of found) {
    const place = address && toPlace(address);
    if (place && !places.some((p) => p.state === place.state && p.country === place.country))
      places.push(place);
  }
  db.prepare(
    "INSERT OR REPLACE INTO place_lookups (query, result, created_at) VALUES (?, ?, ?)",
  ).run(key, JSON.stringify(places), Date.now());
  return places;
}
