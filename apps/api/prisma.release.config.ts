import { fileURLToPath } from "node:url"
import { defineConfig } from "prisma/config"
import {
  authEmailMigration,
  authEmailMigrationPrefix,
} from "./scripts/auth-email-release.mjs"
import { hostedDatabaseTarget } from "./scripts/migration-targets.mjs"

const command = process.argv.slice(2).join(" ")
const deploy = command === "migrate deploy --config prisma.release.config.ts"
const resolveAuthEmail =
  command ===
  `migrate resolve --applied ${authEmailMigration} --config prisma.release.config.ts`
if (!deploy && !resolveAuthEmail) {
  throw new Error("The release config only runs checked-in migrations")
}

const { url } = hostedDatabaseTarget(process.env.DIRECT_URL, "migration")
url.searchParams.set("sslmode", "require")
url.searchParams.set("sslaccept", "strict")
url.searchParams.set(
  "sslcert",
  fileURLToPath(new URL("../../certs/supabase-root-2021.crt", import.meta.url)),
)

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path:
      deploy && process.env.NEXUS_RELEASE_AUTH_EMAIL_PREFIX === "1"
        ? authEmailMigrationPrefix()
        : "prisma/migrations",
  },
  datasource: { url: url.toString() },
})
