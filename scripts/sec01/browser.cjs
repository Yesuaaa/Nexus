module.exports.run = async function run(actors) {
  const { chromium } = await import("playwright")
  const { default: assert } = await import("node:assert/strict")
  const browser = await chromium.launch({
    args: [
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
    ],
  })
  try {
    console.log("Chromium", browser.version())
    const base = "http://127.0.0.1:5173"
    let blocked = 0
    for (const actor of actors) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const context = await browser.newContext({ serviceWorkers: "block" })
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== base) {
          blocked++
          return route.abort()
        }
        return route.continue()
      })
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      assert.equal(
        (
          await page.goto(base + "/login", { waitUntil: "domcontentloaded" })
        ).status(),
        200,
      )
      await page.locator("input[type=password]").first().waitFor()
      if (!actor) {
        console.log("anonymous login render OK")
      } else {
        const result = await page.evaluate(async (a) => {
          const request = async (path, options = {}) => {
            await new Promise((resolve) => setTimeout(resolve, 300))
            return fetch("/api/" + path, {
              redirect: "error",
              ...options,
              signal: AbortSignal.timeout(4000),
            })
          }
          const res = await request("auth/login", {
            method: "POST",
            body: JSON.stringify({ email: a.email, password: a.password }),
            headers: { "content-type": "application/json" },
          })
          if (!res.ok) return { login: res.status }
          const { token } = await res.json()
          const headers = { Authorization: "Bearer " + token }
          const me = await request("auth/me", { headers })
          if (!me.ok) return { me: me.status }
          const { user } = await me.json()
          const checks = {
            account: user.id === a.id && user.role === a.role && user.isActive,
            department: (user.departmentId ?? null) === a.dept,
            head:
              (user.headOf?.id ?? null) ===
              (a.id.startsWith("h") ? a.dept : null),
            grant:
              a.role !== "ADMIN" ||
              (user.permissions.includes("payroll:manage") ===
                (a.id === "m2") &&
                user.permissions.includes("employees:read") ===
                  (a.id === "m1")),
          }
          if (a.id === "c1" || a.id === "c2") {
            const rows = await request("client/service-requests", { headers })
            const body = await rows.text()
            checks.ownRequest =
              rows.status === 200 &&
              body.includes("Synthetic " + a.id) &&
              !body.includes("Synthetic " + (a.id === "c1" ? "c2" : "c1"))
          }
          if (a.id === "h1" || a.id === "s1") {
            const read = await request("workload?week=2026-12-14", { headers })
            checks.workload =
              a.id === "s1"
                ? read.status === 403
                : read.status === 200 &&
                  JSON.stringify(await read.json()).includes("Person s1")
          }
          if (a.id === "c2") {
            const logout = await request("auth/logout", {
              method: "POST",
              headers,
            })
            checks.logout = logout.status === 204
            checks.sessionEnded =
              (await request("auth/me", { headers })).status === 401
          }
          return checks
        }, actor)
        console.log(actor.id, JSON.stringify(result))
        assert(result.account && Object.values(result).every((x) => x === true))
      }
      await context.close()
    }
    assert.equal(blocked, 0)
    console.log("off-origin browser requests", blocked)
  } finally {
    await browser.close()
  }
}
