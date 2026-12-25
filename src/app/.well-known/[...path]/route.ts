/**
 * AI apps look here for a login service before connecting to the MCP endpoint.
 * There is none. This says so in JSON, because the normal "not found" web page
 * may confuse them.
 */
export function GET() {
  return Response.json({ error: "not_found" }, { status: 404 });
}
