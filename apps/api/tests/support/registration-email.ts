import assert from "node:assert/strict"
import type { TestContext } from "node:test"

/** Captures registration codes in an offline API fixture. */
export function mockRegistrationEmail(t: TestContext) {
  const environment = {
    AUTH_EMAIL_ENABLED: "true",
    AUTH_EMAIL_FROM: "Converyn <accounts@example.test>",
    RESEND_API_KEY: "offline-registration-test",
    WEB_ORIGIN: "https://converyn.example.test",
  }
  for (const [key, value] of Object.entries(environment)) {
    const before = process.env[key]
    process.env[key] = value
    t.after(() => {
      if (before === undefined) delete process.env[key]
      else process.env[key] = before
    })
  }

  const fetchLocal = globalThis.fetch
  const codes = new Map<string, string>()
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, options?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      if (url.href !== "https://api.resend.com/emails") {
        assert.equal(
          url.hostname,
          "127.0.0.1",
          "registration fixtures use the local API only",
        )
        return fetchLocal(input, options)
      }
      assert.ok(typeof options?.body === "string")
      const { to, text } = JSON.parse(options.body) as {
        to: string[]
        text: string
      }
      const code = text.match(/\b\d{6}\b/)?.[0]
      assert.ok(to[0] && code)
      codes.set(to[0], code)
      return Response.json({ id: "offline-registration-message" })
    },
  )
  return codes
}
