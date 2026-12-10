import type { NextConfig } from "next"
import path from "node:path"

const staticAssetCsp = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ")

const nextConfig: NextConfig = {
  distDir: process.env.NEXUS_NEXT_DIST_DIR || ".next",
  experimental: {
    agentUpgrade: "security",
    // Rewritten API requests are cut off at 10 MB by default. A showcase
    // gallery can be larger, so match the API's own 15 MB limit.
    proxyClientMaxBodySize: "15mb",
  },
  output: "standalone",
  poweredByHeader: false,
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  // Native DLLs/DSOs loaded by Sharp are not all discovered by file tracing.
  outputFileTracingIncludes: {
    "/*": [
      "../../node_modules/.pnpm/@img+sharp-*/node_modules/@img/sharp-*/lib/**/*",
    ],
  },
  images: {
    qualities: [70, 75],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "*.supabase.com",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: staticAssetCsp,
          },
        ],
      },
    ]
  },
  async rewrites() {
    const apiOrigin = (
      process.env.API_PROXY_TARGET || "http://localhost:3001"
    ).replace(/\/$/, "")

    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }]
  },
}

export default nextConfig
