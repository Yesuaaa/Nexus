import "dotenv/config"
import { defineConfig } from "prisma/config"

// Schema changes are restricted to explicitly local development databases.
// This prevents Prisma migration commands from targeting Supabase, including
// Supabase projects configured with a custom domain.
const commands = process.argv.slice(2)
const mutatesSchema =
  (commands.includes("migrate") &&
    commands.some((command) =>
      ["deploy", "dev", "reset", "resolve"].includes(command),
    )) ||
  (commands.includes("db") &&
    commands.some((command) => ["push", "execute"].includes(command)))
if (mutatesSchema) {
  let host = ""
  try {
    host = new URL(process.env.DIRECT_URL ?? "").hostname.toLowerCase()
  } catch {
    // Missing or invalid targets must not bypass the guard.
  }
  if (!["localhost", "127.0.0.1", "[::1]", "db"].includes(host)) {
    throw new Error(
      "Schema migrations are restricted to local development databases; Supabase and remote targets are prohibited.",
    )
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed/seed.ts" },
  datasource: { url: process.env.DIRECT_URL },
})
