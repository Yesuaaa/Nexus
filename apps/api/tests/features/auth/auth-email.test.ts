import assert from "node:assert/strict"
import { EventEmitter, once } from "node:events"
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"
import {
  registrationProof,
  sendRegistrationCode,
} from "../../../src/features/auth/auth.email.js"
import { hashPassword } from "../../../src/features/auth/auth.password.js"
import {
  authService,
  issueSession,
  tokenHash,
} from "../../../src/features/auth/auth.service.js"
import {
  applyMigrations,
  readMigration,
  startPgliteApp,
  startPgliteDatabase,
} from "../../support/pglite-app.js"
import { mockRegistrationEmail } from "../../support/registration-email.js"

type Mail = { from: string; to: string[]; subject: string; text: string }
const runtimePoliciesMigration = "20261209010000_auth_email_runtime_policies"
type ReleaseClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>
}

function releaseScript(name: string) {
  let directory = process.cwd()
  while (true) {
    const script = resolve(directory, "scripts", name)
    if (existsSync(script)) return pathToFileURL(script).href
    const parent = dirname(directory)
    if (parent === directory)
      throw new Error("Could not find the API release script")
    directory = parent
  }
}

test("hosted release checks the runtime role before and after installing project consultations", async (t) => {
  const {
    verifyHostedRuntimePermissions,
  }: {
    verifyHostedRuntimePermissions: (
      client: ReleaseClient,
      roleOid: string,
      options?: { fullyMigrated: boolean },
    ) => Promise<boolean>
  } = await import(releaseScript("runtime-permissions.mjs"))

  await startPgliteDatabase(t, {
    async migrate(db) {
      const client = {
        query: (sql: string, params?: unknown[]) => db.query(sql, params),
      }
      await db.exec(`
        CREATE ROLE nexus_api LOGIN;
        CREATE ROLE replacement_api LOGIN;
      `)
      const oidFor = async (role: string) => {
        const {
          rows: [identity],
        } = await db.query<{ oid: string }>(
          "SELECT oid::text AS oid FROM pg_roles WHERE rolname = $1",
          [role],
        )
        return identity.oid
      }
      const runtime = await oidFor("nexus_api")
      const replacement = await oidFor("replacement_api")
      assert.equal(await verifyHostedRuntimePermissions(client, runtime), false)

      await applyMigrations(db, (name) => name < runtimePoliciesMigration)
      await db.exec("CREATE ROLE authenticator LOGIN")
      await db.query("SELECT set_config('application_name', $1, false)", [
        `nexus-release-auth:${runtime}`,
      ])
      await db.exec(await readMigration(runtimePoliciesMigration))
      await db.exec(`
        CREATE TABLE public._prisma_migrations (
          migration_name text, finished_at timestamptz, rolled_back_at timestamptz
        );
      `)
      await db.query(
        "INSERT INTO public._prisma_migrations VALUES ($1, now(), NULL)",
        [runtimePoliciesMigration],
      )
      assert.equal(await verifyHostedRuntimePermissions(client, runtime), true)
      await assert.rejects(
        verifyHostedRuntimePermissions(client, replacement),
        /does not match the installed auth email permissions/,
      )
      await assert.rejects(
        verifyHostedRuntimePermissions(client, runtime, {
          fullyMigrated: true,
        }),
        /lacks the required project consultation permissions/,
      )

      await db.exec(
        await readMigration("20261211100000_project_chat_consultations"),
      )
      await db.exec(await readMigration("20261209110000_workforce_log_windows"))
      assert.equal(
        await verifyHostedRuntimePermissions(client, runtime, {
          fullyMigrated: true,
        }),
        true,
      )

      // Grants on the table do not give a replacement role access through RLS.
      await db.exec(`
        ALTER POLICY auth_email_api_runtime
          ON public."RegistrationEmailChallenge" TO replacement_api;
        ALTER POLICY auth_email_api_runtime
          ON public."PasswordResetChallenge" TO replacement_api;
        GRANT SELECT, INSERT, UPDATE, DELETE
          ON public."RegistrationEmailChallenge", public."PasswordResetChallenge" TO replacement_api;
        GRANT SELECT, INSERT, UPDATE ON public."ProjectConsultation" TO replacement_api;
      `)
      await assert.rejects(
        verifyHostedRuntimePermissions(client, replacement),
        /lacks the required project consultation permissions/,
      )
      await db.exec(`
        ALTER POLICY project_consultation_runtime
          ON public."ProjectConsultation" TO replacement_api;
        REVOKE UPDATE ON public."ProjectConsultation" FROM replacement_api;
      `)
      await assert.rejects(
        verifyHostedRuntimePermissions(client, replacement, {
          fullyMigrated: true,
        }),
        /lacks the required project consultation permissions/,
      )
      await db.exec(
        'GRANT UPDATE ON public."ProjectConsultation" TO replacement_api',
      )
      await assert.rejects(
        verifyHostedRuntimePermissions(client, replacement, {
          fullyMigrated: true,
        }),
        /lacks the required Workforce Logs permissions/,
      )
      await db.exec(`
        ALTER POLICY workforce_log_window_runtime ON public."WorkforceLogWindow" TO replacement_api;
        GRANT SELECT, INSERT, DELETE ON public."WorkforceLogWindow" TO replacement_api;
      `)
      assert.equal(
        await verifyHostedRuntimePermissions(client, replacement, {
          fullyMigrated: true,
        }),
        true,
      )
    },
  })
})

test("the auth email migration preserves an existing verification timestamp", async (t) => {
  const migration = "20261209000000_auth_email_challenges"
  const { prisma } = await startPgliteDatabase(t, {
    async migrate(db) {
      await applyMigrations(db, (name) => name < migration)
      await db.exec(`
        ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
        INSERT INTO "User" (id, email, "passwordHash", "updatedAt", "emailVerifiedAt")
        VALUES ('verified-client', 'verified@example.test', 'test-only', CURRENT_TIMESTAMP, '2026-12-08 01:02:03.456');
      `)
      await applyMigrations(db, (name) => name >= migration)
    },
  })
  const account = await prisma.user.findUniqueOrThrow({
    where: { id: "verified-client" },
  })
  assert.equal(
    account.emailVerifiedAt?.toISOString(),
    "2026-12-08T01:02:03.456Z",
  )
  assert.equal(account.emailRecoveryBlocked, false)
  assert.equal(await prisma.registrationEmailChallenge.count(), 0)
  assert.equal(await prisma.passwordResetChallenge.count(), 0)
})

test(
  "Resend email verification and account recovery",
  { timeout: 120_000 },
  async (t) => {
    const environment = {
      AUTH_EMAIL_ENABLED: "true",
      AUTH_EMAIL_FROM: "Converyn <accounts@example.com>",
      RESEND_API_KEY: "offline-resend-key",
      WEB_ORIGIN: "https://converyn.example",
    }
    for (const [key, value] of Object.entries(environment)) {
      const before = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (before === undefined) delete process.env[key]
        else process.env[key] = before
      })
    }

    const { base, prisma } = await startPgliteApp(t, {
      async migrate(db) {
        await applyMigrations(db, (name) => name < runtimePoliciesMigration)
        await db.exec(`
          CREATE ROLE nexus_auth_runtime LOGIN;
          CREATE ROLE unrelated_login LOGIN;
          CREATE ROLE anon;
          CREATE ROLE authenticated;
          CREATE ROLE authenticator LOGIN;
          GRANT anon, authenticated TO authenticator;
          GRANT USAGE ON SCHEMA public TO nexus_auth_runtime, unrelated_login;
          GRANT SELECT ON ALL TABLES IN SCHEMA public TO nexus_auth_runtime;
          GRANT INSERT, UPDATE, DELETE ON "User", "Session", "RefreshToken" TO nexus_auth_runtime;
          GRANT INSERT, UPDATE, DELETE ON "RegistrationEmailChallenge" TO nexus_auth_runtime;
          GRANT ALL ON "RegistrationEmailChallenge", "PasswordResetChallenge" TO anon, authenticated, unrelated_login;
          ALTER TABLE "RegistrationEmailChallenge" ENABLE ROW LEVEL SECURITY;
          ALTER TABLE "PasswordResetChallenge" ENABLE ROW LEVEL SECURITY;
        `)

        async function attemptInsert(
          role: "nexus_auth_runtime" | "unrelated_login",
        ) {
          await db.transaction(async (tx) => {
            await tx.exec(`SET LOCAL ROLE ${role}`)
            await tx.exec(`
              INSERT INTO "RegistrationEmailChallenge"
                ("email", "id", "codeHash", "attemptsRemaining", "requestedAt", "expiresAt")
              VALUES ('rls-test@example.test', 'rls-test', 'test-only', 5, now(), now());
            `)
          })
        }
        await assert.rejects(
          attemptInsert("nexus_auth_runtime"),
          /violates row-level security policy/,
        )

        // The session pooler leaves its own name in place at connection startup.
        await db.exec("SET application_name = 'Supavisor'")
        const releaseClient = {
          async query(sql: string, params?: unknown[]) {
            if (!sql.includes("DO $$")) return db.query(sql, params)
            await db.exec(sql)
            return { rows: [] }
          },
        }
        const {
          applyAuthEmailMigration,
          authEmailMigrationRecorded,
        }: {
          applyAuthEmailMigration: (
            client: ReleaseClient,
            roleOid: string,
          ) => Promise<void>
          authEmailMigrationRecorded: (
            client: ReleaseClient,
          ) => Promise<boolean>
        } = await import(releaseScript("auth-email-release.mjs"))
        const {
          rows: [runtime],
        } = await db.query<{ oid: string }>(`
          SELECT oid::text AS oid FROM pg_roles WHERE rolname = 'nexus_auth_runtime'
        `)
        assert.equal(await authEmailMigrationRecorded(releaseClient), false)
        await applyAuthEmailMigration(releaseClient, runtime.oid)
        // A retry after the policy commit can record it without applying it a second time.
        assert.equal(await authEmailMigrationRecorded(releaseClient), false)
        await applyAuthEmailMigration(releaseClient, runtime.oid)
        const application = await db.query<{ name: string }>(
          "SELECT current_setting('application_name') AS name",
        )
        assert.equal(application.rows[0].name, "Supavisor")

        await assert.rejects(
          attemptInsert("unrelated_login"),
          /violates row-level security policy/,
        )
        const { rows } = await db.query<{ accessible: boolean }>(`
          SELECT EXISTS (
            SELECT 1 FROM unnest(ARRAY['anon','authenticated','authenticator']) AS roles(role_name)
            CROSS JOIN unnest(ARRAY['public."RegistrationEmailChallenge"','public."PasswordResetChallenge"']) AS tables(table_name)
            WHERE has_table_privilege(role_name, table_name, 'SELECT,INSERT,UPDATE,DELETE')
          ) AS accessible;
        `)
        assert.equal(rows[0].accessible, false)
      },
    })
    await prisma.$executeRaw`SET ROLE nexus_auth_runtime`
    const fetchLocal = globalThis.fetch
    const mails: Mail[] = []
    const mailEvents = new EventEmitter()
    let providerStatus = 200
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, options: RequestInit) => {
        assert.equal(url, "https://api.resend.com/emails")
        assert.equal(options.method, "POST")
        assert.equal(
          new Headers(options.headers).get("authorization"),
          "Bearer offline-resend-key",
        )
        assert.ok(typeof options.body === "string")
        const mail = JSON.parse(options.body) as Mail
        assert.equal(mail.from, environment.AUTH_EMAIL_FROM)
        mails.push(mail)
        mailEvents.emit("mail", mail)
        return Response.json(
          { id: "offline-message" },
          { status: providerStatus },
        )
      },
    )
    const post = (path: string, body: unknown) =>
      fetchLocal(`${base}/auth/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    const registration = {
      email: "new@example.com",
      password: "Original-password1!",
      fullName: "New Client",
    }

    const requested = await post("register", registration)
    assert.equal(requested.status, 202)
    const { challengeId } = (await requested.json()) as { challengeId: string }
    const verificationMail = mails[0]
    assert.deepEqual(verificationMail.to, [registration.email])
    const code = verificationMail.text.match(/\b\d{6}\b/)?.[0]
    assert.ok(code)
    assert.equal(await prisma.user.count(), 0)
    assert.equal(await prisma.session.count(), 0)
    assert.equal(
      (
        await post("login", {
          email: registration.email,
          password: registration.password,
        })
      ).status,
      401,
    )
    const stored = await prisma.registrationEmailChallenge.findUniqueOrThrow({
      where: { email: registration.email },
    })
    assert.notEqual(stored.codeHash, code)
    assert.equal((await post("register", registration)).status, 429)
    assert.equal(mails.length, 1)

    const confirmation = {
      ...registration,
      challengeId,
      verificationCode: code,
    }
    for (const malformedCode of [
      code.slice(1),
      `${code}0`,
      `a${code.slice(1)}`,
    ]) {
      assert.throws(
        () => registrationProof(registration.email, challengeId, malformedCode),
        { status: 400, message: "Enter a valid verification code" },
      )
    }
    assert.equal(
      (
        await post("register", {
          ...confirmation,
          email: "different@example.com",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await post("register", {
          ...confirmation,
          verificationCode: code === "000000" ? "111111" : "000000",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await prisma.registrationEmailChallenge.findUniqueOrThrow({
          where: { email: registration.email },
        })
      ).attemptsRemaining,
      4,
    )
    assert.equal(await prisma.user.count(), 0)

    await prisma.registrationEmailChallenge.update({
      where: { email: registration.email },
      data: { attemptsRemaining: 0 },
    })
    assert.equal((await post("register", confirmation)).status, 400)
    await prisma.registrationEmailChallenge.update({
      where: { email: registration.email },
      data: { attemptsRemaining: 5, expiresAt: new Date(0) },
    })
    assert.equal((await post("register", confirmation)).status, 400)
    const resent = await post("register", registration)
    assert.equal(resent.status, 202)
    const replacement = (await resent.json()) as { challengeId: string }
    const replacementCode = mails[1].text.match(/\b\d{6}\b/)?.[0]
    assert.ok(replacementCode)
    assert.equal((await post("register", confirmation)).status, 400)

    const registered = await post("register", {
      ...confirmation,
      ...replacement,
      verificationCode: replacementCode,
    })
    assert.equal(registered.status, 201)
    const session = (await registered.json()) as {
      token: string
      refreshToken: string
    }
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: registration.email },
    })
    assert.ok(user.emailVerifiedAt)
    assert.equal(user.contactNumber, null)
    assert.equal(user.role, "USER")
    assert.equal(await prisma.registrationEmailChallenge.count(), 0)
    assert.equal(await prisma.session.count({ where: { userId: user.id } }), 1)

    providerStatus = 503
    assert.equal(
      (
        await post("register", {
          ...registration,
          email: "provider-failure@example.com",
        })
      ).status,
      503,
    )
    assert.equal(await prisma.user.count(), 1)
    providerStatus = 200

    const staff = await prisma.user.create({
      data: {
        email: "legacy-staff@example.com",
        passwordHash: await hashPassword(registration.password),
        role: "STAFF",
      },
    })
    const inactive = await prisma.user.create({
      data: {
        email: "inactive@example.com",
        passwordHash: staff.passwordHash,
        isActive: false,
      },
    })
    const staffSession = await issueSession(staff)
    const inactiveResponse = await post("forgot-password", {
      email: inactive.email,
    })
    const unknownResponse = await post("forgot-password", {
      email: "unknown@example.com",
    })
    assert.equal(inactiveResponse.status, 204)
    assert.equal(unknownResponse.status, 204)
    assert.equal(await inactiveResponse.text(), await unknownResponse.text())

    async function resetLink(email: string) {
      const delivered = once(mailEvents, "mail", {
        signal: AbortSignal.timeout(5_000),
      })
      assert.equal((await post("forgot-password", { email })).status, 204)
      const [mail] = (await delivered) as [Mail]
      assert.deepEqual(mail.to, [email])
      const href = mail.text.match(/https:\/\/\S+/)?.[0]
      assert.ok(href)
      const url = new URL(href)
      assert.equal(url.origin, environment.WEB_ORIGIN)
      assert.equal(url.pathname, "/reset-password")
      const token = new URLSearchParams(url.hash.slice(1)).get("token")
      assert.ok(token)
      return { url, token }
    }

    const clientReset = await resetLink(user.email)
    const staffReset = await resetLink(staff.email)
    assert.equal(staffReset.url.searchParams.get("portal"), "workforce")
    assert.equal(mails.length, 5)
    assert.equal(
      (await post("forgot-password", { email: user.email })).status,
      204,
    )
    const reset = (token: string, newPassword = "Updated-password2!") =>
      post("reset-password", { token, newPassword })
    const challenge = await prisma.passwordResetChallenge.findUniqueOrThrow({
      where: { userId: user.id },
    })
    assert.equal(challenge.tokenHash, tokenHash(clientReset.token))
    assert.equal((await reset(clientReset.token, "weak")).status, 400)
    const results = await Promise.all([
      reset(clientReset.token),
      reset(clientReset.token),
    ])
    assert.deepEqual(
      results.map((response) => response.status).sort(),
      [204, 400],
    )
    assert.equal(mails.length, 5)

    const currentAccount = (token: string) =>
      fetchLocal(`${base}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    assert.equal((await currentAccount(session.token)).status, 401)
    await assert.rejects(issueSession(user), /Invalid email or password/)
    assert.equal(
      (await post("refresh", { refreshToken: session.refreshToken })).status,
      401,
    )
    assert.equal((await currentAccount(staffSession.token)).status, 200)
    assert.equal(
      (
        await post("login", {
          email: user.email,
          password: registration.password,
        })
      ).status,
      401,
    )
    assert.equal(
      (
        await post("login", {
          email: user.email,
          password: "Updated-password2!",
        })
      ).status,
      200,
    )

    await prisma.passwordResetChallenge.update({
      where: { userId: staff.id },
      data: { expiresAt: new Date(0) },
    })
    assert.equal((await reset(staffReset.token)).status, 400)
    await prisma.user.update({
      where: { id: staff.id },
      data: { email: "changed-staff@example.com" },
    })
    assert.equal(await prisma.passwordResetChallenge.count(), 0)
    const edited = await prisma.user.update({
      where: { id: user.id },
      data: { email: "changed-client@example.com" },
    })
    assert.equal(edited.emailVerifiedAt, null)
    assert.equal(edited.emailRecoveryBlocked, true)
  },
)

test("a code that could not be emailed leaves the earlier code working", async (t) => {
  const { prisma } = await startPgliteApp(t)
  const codes = mockRegistrationEmail(t)
  const deliver = globalThis.fetch
  const registration = {
    email: "resend@example.com",
    password: "Original-password1!",
    fullName: "New Client",
    contactNumber: "09123456789",
  }
  t.mock.method(console, "error", () => undefined)

  // Nothing is left behind by a first email that fails, so asking again works.
  let failing = true
  t.mock.method(
    globalThis,
    "fetch",
    (input: string | URL | Request, options?: RequestInit) =>
      failing
        ? Promise.resolve(new Response(null, { status: 503 }))
        : deliver(input, options),
  )
  await assert.rejects(sendRegistrationCode(registration.email), {
    status: 503,
  })
  assert.equal(await prisma.registrationEmailChallenge.count(), 0)

  failing = false
  const { challengeId } = await sendRegistrationCode(registration.email)
  const code = codes.get(registration.email)
  assert.ok(code)

  // A minute later the client asks for another code and the email fails.
  await prisma.registrationEmailChallenge.update({
    where: { email: registration.email },
    data: { requestedAt: new Date(Date.now() - 61_000), attemptsRemaining: 3 },
  })
  const before = await prisma.registrationEmailChallenge.findMany()
  failing = true
  await assert.rejects(sendRegistrationCode(registration.email), {
    status: 503,
  })
  assert.deepEqual(await prisma.registrationEmailChallenge.findMany(), before)

  const account = await authService.register({
    ...registration,
    challengeId,
    verificationCode: code,
  })
  assert.ok("token" in account)
})

test("sign-up says when account email is switched off", async (t) => {
  await startPgliteApp(t)
  const before = process.env.AUTH_EMAIL_ENABLED
  process.env.AUTH_EMAIL_ENABLED = "false"
  t.after(() => {
    if (before === undefined) delete process.env.AUTH_EMAIL_ENABLED
    else process.env.AUTH_EMAIL_ENABLED = before
  })
  await assert.rejects(
    authService.register({
      email: "off@example.com",
      password: "Original-password1!",
      fullName: "New Client",
      contactNumber: "09123456789",
    }),
    { status: 503, code: "REGISTRATION_UNAVAILABLE" },
  )
})
