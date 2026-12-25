import { createHash, timingSafeEqual } from "node:crypto";
import { createMcpHandler } from "mcp-handler";
import { mcpKey } from "@/lib/mcp/address";
import { INSTRUCTIONS, registerTools } from "@/lib/mcp/tools";

// The agency's MCP endpoint. There is no sign-in: the secret key in the address
// is what grants access, so whoever has the full address can read and change
// every submitted application. Changing MCP_KEY cuts off everyone using it.

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "time-tours-visa", version: "1.0.0" },
  instructions: INSTRUCTIONS,
});

const digest = (text: string) => createHash("sha256").update(text).digest();

async function handle(request: Request, { params }: RouteContext<"/api/mcp/[key]">) {
  const key = mcpKey();
  const given = (await params).key;
  if (!key || !timingSafeEqual(digest(given), digest(key)))
    return new Response("Not found", { status: 404 });
  return handler(request);
}

export { handle as GET, handle as POST, handle as DELETE };
