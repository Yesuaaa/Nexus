import { fileURLToPath } from "node:url"
import { defineConfig } from "prisma/config"
import {
  authEmailReleaseApplicationName,
  hostedDatabaseTarget,
} from "./scripts/migration-targets.mjs"

if (
  process.argv.slice(2).join(" ") !==
  "migrate deploy --config prisma.release.config.ts"
) {
  throw new Error("The release config only runs checked-in migrations")
}

const { url } = hostedDatabaseTarget(process.env.DIRECT_URL, "migration")
url.searchParams.set(
  "application_name",
  authEmailReleaseApplicationName(process.env.NEXUS_RELEASE_RUNTIME_ROLE_OID),
)
url.searchParams.set("sslmode", "require")
url.searchParams.set("sslaccept", "strict")
url.searchParams.set(
  "sslcert",
  fileURLToPath(new URL("../../certs/supabase-root-2021.crt", import.meta.url)),
)

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: url.toString() },
})
