import "server-only";
import { headers } from "next/headers";

/** The secret in the MCP address, or null if MCP is off. */
export function mcpKey(): string | null {
  const key = process.env.MCP_KEY ?? "";
  // A short key could be guessed, so it counts as not set.
  return key.length >= 32 ? key : null;
}

const LOCAL = /^([\w-]+\.)?localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;

/** Where AI apps connect, split so that the secret can be hidden on screen. */
export async function mcpAddresses(): Promise<{ label: string; url: string; key: string }[]> {
  const key = mcpKey();
  if (!key) return [];
  const list = await headers();
  // Behind a proxy, "host" is the internal name; the public one is forwarded.
  const candidates = [
    list.get("x-forwarded-host")?.split(",")[0].trim(),
    list.get("host"),
    process.env.RAILWAY_PUBLIC_DOMAIN,
  ].filter((name): name is string => Boolean(name));
  const host = candidates.find((name) => !LOCAL.test(name)) ?? candidates[0] ?? "";
  const isLocal = LOCAL.test(host);
  const address = (origin: string) => `${origin}/api/mcp/`;

  if (!isLocal) return [{ label: "MCP address", url: address(`https://${host}`), key }];
  // Apps on the web can't reach this computer, except through the tunnel.
  const tunnel = process.env.DEV_TUNNEL_HOST;
  return [
    ...(tunnel ? [{ label: "MCP address", url: address(`https://${tunnel}`), key }] : []),
    { label: tunnel ? "On this computer" : "MCP address", url: address(`http://${host}`), key },
  ];
}
