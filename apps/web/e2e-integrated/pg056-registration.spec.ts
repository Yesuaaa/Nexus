import { randomBytes } from "node:crypto"
import { expect, test } from "@playwright/test"

type Receipt = {
  method: string
  path: string
  status: number
  correlationId: string
  actor: string | null
}
type RegistrationState = {
  receipts: Receipt[]
  changed: string[]
  rowSignatures: Record<string, string[]>
  registrationCodes: Record<string, string>
  users: {
    id: string
    email: string
    role: string
    isActive: boolean
    sessions: { id: string; refreshTokens: { id: string }[] }[]
  }[]
}
test("PG-056-T020 genuine Chromium registration rewrite", async ({
  browser,
  baseURL,
  request,
}) => {
  const observerKey = process.env.PG056_OBSERVER_KEY ?? ""
  expect(/^[a-f0-9]{32}$/.test(observerKey)).toBe(true)
  const observe = async (): Promise<RegistrationState> => {
    const response = await request.get("http://127.0.0.1:31862/__pg056/state", {
      headers: { "x-pg056-observer-key": observerKey },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  for (const [variant, email, inquiry, desiredStatus] of [
    ["V083", "pg056-rewrite-first@example.com", "", 201],
    ["V084", "pg056-rewrite-second@example.com", "?service=qa-service", 201],
    ["V085", "pg056-rewrite-first@example.com", "", 409],
  ] as const) {
    await test.step(variant, async () => {
      const before = await observe()
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        const registration = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/auth/register",
        )
        await page.goto(`/register${inquiry}`)
        const form = page.locator("main form")
        const password = `Strong1!${randomBytes(16).toString("hex")}`
        await form.getByLabel("First name", { exact: true }).fill("QA")
        await form.getByLabel("Last name", { exact: true }).fill("Rewrite")
        await form
          .getByLabel("Contact number", { exact: true })
          .fill("09123456789")
        await form.getByLabel("Email address", { exact: true }).fill(email)
        await form.getByLabel("Password", { exact: true }).fill(password)
        await form
          .getByLabel("Confirm Password", { exact: true })
          .fill(password)
        await form
          .getByRole("button", { name: "Create Account", exact: true })
          .click()
        let response = await registration
        if (desiredStatus === 201) {
          expect(response.status()).toBe(202)
          const pending = await observe()
          expect(pending.users).toEqual(before.users)
          for (const table of ["User", "Session", "RefreshToken"]) {
            expect(pending.rowSignatures[table]).toEqual(
              before.rowSignatures[table],
            )
          }
          const code = pending.registrationCodes[email]
          expect(code).toMatch(/^\d{8}$/)
          const confirmation = page.waitForResponse(
            (reply) => new URL(reply.url()).pathname === "/api/auth/register",
          )
          await page.getByLabel("Verification code").fill(code)
          await form
            .getByRole("button", { name: "Create Account", exact: true })
            .click()
          response = await confirmation
        }
        expect(new URL(response.url()).origin).toBe(baseURL)
        expect(response.status()).toBe(desiredStatus)
        const correlationId = await response.headerValue("x-correlation-id")
        expect(correlationId).toBeTruthy()
        if (desiredStatus === 201) {
          await expect(page).toHaveURL(
            inquiry ? /\/services\?service=qa-service$/ : /\/dashboard$/,
          )
          const stored = await page.evaluate(() => ({
            session: Boolean(
              sessionStorage.getItem("nexus.auth.token") &&
              sessionStorage.getItem("nexus.auth.refreshToken"),
            ),
            local: Boolean(
              localStorage.getItem("nexus.auth.token") ||
              localStorage.getItem("nexus.auth.refreshToken"),
            ),
          }))
          expect(stored).toEqual({ session: true, local: false })
        } else {
          await expect(page).toHaveURL(/\/register$/)
          await expect(
            page.getByText(
              "This email is already registered. Sign in instead.",
            ),
          ).toBeVisible()
        }
        const current =
          desiredStatus === 201
            ? await page.evaluate(async () => {
                const token = sessionStorage.getItem("nexus.auth.token")
                const reply = await fetch("/api/auth/me", {
                  headers: { authorization: `Bearer ${token}` },
                })
                const value = (await reply.json()) as {
                  user?: { id: string; role: string }
                }
                return {
                  status: reply.status,
                  correlationId: reply.headers.get("x-correlation-id"),
                  actor: value.user?.id,
                  role: value.user?.role,
                }
              })
            : undefined
        const after = await observe()
        const receipt = after.receipts.find(
          (item) => item.correlationId === correlationId,
        )
        expect(receipt).toMatchObject({
          path: "/api/auth/register",
          method: "POST",
          status: desiredStatus,
        })
        const account = after.users.find((user) => user.email === email)
        expect(account).toMatchObject({ role: "USER", isActive: true })
        expect(account?.sessions).toHaveLength(1)
        expect(account?.sessions[0].refreshTokens).toHaveLength(1)
        if (current) {
          expect(current).toMatchObject({
            status: 200,
            actor: account?.id,
            role: "USER",
          })
          expect(
            after.receipts.find(
              (item) => item.correlationId === current.correlationId,
            ),
          ).toMatchObject({
            method: "GET",
            path: "/api/auth/me",
            status: 200,
            actor: account?.id,
          })
        }
        expect(after.changed).toEqual(["RefreshToken", "Session", "User"])
        const allowedAdditions =
          desiredStatus === 201 ? ["RefreshToken", "Session", "User"] : []
        const sameTables =
          JSON.stringify(Object.keys(before.rowSignatures)) ===
          JSON.stringify(Object.keys(after.rowSignatures))
        expect(sameTables, "independent table inventory").toBe(true)
        for (const [table, signatures] of Object.entries(
          before.rowSignatures,
        )) {
          const currentSignatures = after.rowSignatures[table]
          expect(
            currentSignatures.length,
            `independent row count for ${table}`,
          ).toBe(signatures.length + Number(allowedAdditions.includes(table)))
          expect(
            signatures.every((signature) =>
              currentSignatures.includes(signature),
            ),
            `protected rows in ${table}`,
          ).toBe(true)
        }
        if (desiredStatus === 409) expect(after.users).toEqual(before.users)
        await test.info().attach(`${variant}-receipt`, {
          body: JSON.stringify({
            variant,
            chromium: {
              correlationId,
              status: response.status(),
              method: "POST",
              path: "/api/auth/register",
            },
            express: receipt,
            current,
            protectedComparison: {
              preservedExistingRows: true,
              allowedAdditions,
              comparedTables: Object.keys(after.rowSignatures).length,
              excludedField: "Session.lastActiveAt",
            },
            state: after.users,
          }),
          contentType: "application/json",
        })
      } finally {
        await context.close()
      }
    })
  }
})
