import { findPlaces } from "@/lib/places";
import { getVisitor } from "@/lib/visitor";

const text = (value: unknown) =>
  typeof value === "string" ? value.trim().slice(0, 100) : undefined;

// A route rather than a server action: actions run one at a time in the
// browser, so a slow lookup would hold up autosave.
export async function POST(request: Request) {
  if (!(await getVisitor())) return new Response(null, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return new Response(null, { status: 400 });

  try {
    const places = await findPlaces({
      city: text(body.city),
      state: text(body.state),
      country: text(body.country),
    });
    return Response.json({ places });
  } catch {
    return new Response(null, { status: 503 });
  }
}
