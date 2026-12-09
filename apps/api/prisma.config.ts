import "dotenv/config"
import { defineConfig } from "prisma/config"
import { isLocalMigrationTarget } from "./scripts/migration-targets.mjs"

// The default CLI config permits schema changes only in local development.
const commands = process.argv.slice(2)
const mutatesSchema =
  (commands.includes("migrate") &&
    commands.some((command) =>
      ["deploy", "dev", "reset", "resolve"].includes(command),
    )) ||
  (commands.includes("db") &&
    commands.some((command) => ["push", "execute"].includes(command)))
if (mutatesSchema && !isLocalMigrationTarget(process.env.DIRECT_URL)) {
  throw new Error(
    "Schema migrations are restricted to local development databases in the default Prisma config.",
  )
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed/seed.ts" },
  datasource: { url: process.env.DIRECT_URL },
})
