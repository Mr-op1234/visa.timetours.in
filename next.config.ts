import type { NextConfig } from "next";

// Set in .env.local while sharing the dev server through a tunnel.
const tunnelHost = process.env.DEV_TUNNEL_HOST;

const nextConfig: NextConfig = {
  allowedDevOrigins: tunnelHost ? [tunnelHost] : [],
  // Cloudflare tells browsers to keep dev styles and scripts for 4 hours, which
  // mixes new pages with old styles, and it overrides Cache-Control. "Vary: *"
  // makes browsers check for a newer file every time anyway, and the id gives
  // files a new address on every server start.
  ...(tunnelHost && {
    deploymentId: `dev-${Date.now()}`,
    headers: async () => [
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Vary", value: "*" }],
      },
    ],
  }),
  // Server function logs include their arguments, which here are passport details.
  // The MCP address contains its secret key.
  logging: { serverFunctions: false, incomingRequests: { ignore: [/\/api\/mcp\//] } },
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
