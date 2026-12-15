const localHosts = new Set(["localhost", "127.0.0.1", "[::1]", "db"])

/** @param {string | undefined} roleOid */
export function authEmailReleaseApplicationName(roleOid) {
  if (
    !roleOid ||
    !/^[1-9]\d{0,9}$/.test(roleOid) ||
    Number(roleOid) > 4_294_967_295
  ) {
    throw new Error("Expected the database OID of the API runtime role")
  }
  return `nexus-release-auth:${roleOid}`
}

/** @param {string | undefined} value */
export function isLocalMigrationTarget(value) {
  try {
    const url = new URL(value ?? "")
    return (
      ["postgresql:", "postgres:"].includes(url.protocol) &&
      localHosts.has(url.hostname.toLowerCase()) &&
      !url.searchParams.has("host") &&
      !url.searchParams.has("hostaddr")
    )
  } catch {
    return false
  }
}

/**
 * The workflow holds the hosted credentials. These checks also catch a release
 * started on the wrong branch or from a different workflow.
 * @param {NodeJS.ProcessEnv} env
 * @param {string} workflow
 */
function hostedProject(env, workflow) {
  const { GITHUB_REPOSITORY, SUPABASE_PROJECT_REF } = env
  if (
    env.GITHUB_ACTIONS !== "true" ||
    env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    env.GITHUB_REF !== "refs/heads/main" ||
    !GITHUB_REPOSITORY ||
    env.GITHUB_WORKFLOW_REF !==
      `${GITHUB_REPOSITORY}/.github/workflows/${workflow}@refs/heads/main` ||
    !SUPABASE_PROJECT_REF ||
    !/^[a-z0-9]{20}$/.test(SUPABASE_PROJECT_REF)
  ) {
    return undefined
  }
  return SUPABASE_PROJECT_REF
}

/**
 * @param {string | undefined} value
 * @param {"runtime" | "migration"} connection
 * @param {NodeJS.ProcessEnv} [env]
 */
export function hostedDatabaseTarget(value, connection, env = process.env) {
  const project = hostedProject(env, "release.yml")
  if (!project || env.NEXUS_MIGRATION_ENVIRONMENT !== "production") {
    throw new Error("Hosted migrations require the approved release workflow")
  }
  return supabaseDatabaseTarget(value, connection, project, env)
}

/**
 * @param {string | undefined} value
 * @param {NodeJS.ProcessEnv} [env]
 */
export function hostedSeedDatabaseTarget(value, env = process.env) {
  const project = hostedProject(env, "seed.yml")
  if (!project) {
    throw new Error("Hosted seeding requires the production seed workflow")
  }
  return supabaseDatabaseTarget(value, "runtime", project, env)
}

/**
 * @param {string | undefined} value
 * @param {"runtime" | "migration"} connection
 * @param {string} project
 * @param {NodeJS.ProcessEnv} env
 */
function supabaseDatabaseTarget(value, connection, project, env) {
  const url = new URL(value ?? "")
  const port = url.port || "5432"
  const user = decodeURIComponent(url.username)
  const pooled =
    url.hostname === env.SUPABASE_POOLER_HOST &&
    url.hostname.endsWith(".pooler.supabase.com") &&
    user.endsWith(`.${project}`)
  const direct = url.hostname === `db.${project}.supabase.co`
  const role = pooled ? user.slice(0, -(project.length + 1)) : user
  const transactionPool = connection === "runtime" && pooled && port === "6543"

  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.pathname !== "/postgres" ||
    url.hash ||
    !role ||
    !url.password ||
    (!direct && !pooled) ||
    (port !== "5432" && !transactionPool)
  ) {
    throw new Error("Expected a connection to the approved Supabase database")
  }

  for (const [key, setting] of url.searchParams) {
    if (
      url.searchParams.getAll(key).length !== 1 ||
      !(
        (key === "schema" && setting === "public") ||
        (key === "sslmode" && ["require", "verify-full"].includes(setting)) ||
        (key === "pgbouncer" && setting === "true" && transactionPool)
      )
    ) {
      throw new Error("Unsupported hosted database URL option")
    }
  }

  return { url, role }
}
