module.exports.run = async function run(actor, path, profile) {
  const { default: puppet } = await import("puppeteer-core")
  const { chromium } = await import("playwright")
  const { default: lighthouse } = await import("lighthouse")
  const base = "http://127.0.0.1:5173"
  const mobile = profile === "mobile"
  const browser = await puppet.launch({
    executablePath: chromium.executablePath(),
    args: [
      "--no-sandbox",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--disable-dev-shm-usage",
    ],
  })
  try {
    const page = await browser.newPage()
    let outside = false
    page.on("request", (request) => {
      if (
        /^https?:/.test(request.url()) &&
        new URL(request.url()).origin !== base
      )
        outside = true
    })
    if (actor) {
      const res = await fetch(base + "/api/auth/login", {
        redirect: "error",
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: actor.email, password: actor.password }),
      })
      if (!res.ok) throw Error("login")
      const { token, refreshToken } = await res.json()
      await page.evaluateOnNewDocument(
        (origin, t, r) => {
          if (globalThis.location.origin === origin) {
            sessionStorage.setItem("nexus.auth.token", t)
            sessionStorage.setItem("nexus.auth.refreshToken", r)
          }
        },
        base,
        token,
        refreshToken,
      )
    }
    const settings = {
      formFactor: profile,
      throttlingMethod: "provided",
      screenEmulation: {
        mobile,
        width: mobile ? 390 : 1350,
        height: mobile ? 844 : 940,
        deviceScaleFactor: mobile ? 2 : 1,
        disabled: false,
      },
      onlyCategories: ["performance", "accessibility", "best-practices"],
      maxWaitForLoad: 14000,
      disableStorageReset: true,
    }
    const { lhr } = await lighthouse(
      base + path,
      { logLevel: "error" },
      { extends: "lighthouse:default", settings },
      page,
    )
    if (outside) throw Object.assign(Error("scope"), { code: "SCOPE" })
    if (
      lhr.runtimeError ||
      new URL(page.url()).pathname !== path ||
      new URL(lhr.finalDisplayedUrl).pathname !== path
    ) {
      console.log(
        JSON.stringify({ path, profile, status: "redirect-or-incomplete" }),
      )
      return
    }
    if (actor) {
      const same = await page.evaluate(async () => {
        const r = await fetch("/api/auth/me", {
          headers: {
            Authorization:
              "Bearer " + sessionStorage.getItem("nexus.auth.token"),
          },
        })
        return r.ok ? (await r.json()).user.id : null
      })
      if (same !== actor.id) throw Error("identity")
    }
    const audits = lhr.audits
    const totals = audits["resource-summary"]?.details?.items ?? []
    const bytes = (type) =>
      totals.find((x) => x.resourceType === type)?.transferSize ?? null
    const metrics = [
      "largest-contentful-paint",
      "first-contentful-paint",
      "speed-index",
      "total-blocking-time",
      "cumulative-layout-shift",
    ].map((k) => audits[k]?.numericValue ?? null)
    const waterfall = (audits["network-requests"]?.details?.items ?? []).map(
      (x) => {
        const path = x.url.startsWith(base + "/api/")
          ? new URL(x.url).pathname.replace(/sec01-[a-f0-9-]+/g, "fixture")
          : x.resourceType
        return [
          path,
          Math.round(x.rendererStartTime ?? x.startTime),
          Math.round(x.networkEndTime ?? x.endTime),
          x.transferSize,
          x.statusCode,
        ]
      },
    )
    const detail = await page.evaluate(() => ({
      elements: globalThis.document.querySelectorAll("*").length,
      interactive: Math.round(
        performance.getEntriesByType("navigation")[0].domInteractive,
      ),
    }))
    const failed = Object.values(audits)
      .filter((x) => x.score !== null && x.score < 0.9)
      .map((x) => x.id)
    console.log(
      JSON.stringify({
        path,
        profile,
        version: lhr.lighthouseVersion,
        scores: Object.fromEntries(
          Object.entries(lhr.categories).map(([k, v]) => [k, v.score]),
        ),
        metrics,
        js: bytes("script"),
        total: bytes("total"),
        failed,
        waterfall,
        detail,
        main: audits["mainthread-work-breakdown"]?.numericValue,
        jsTime: audits["bootup-time"]?.numericValue,
        blocking: audits["render-blocking-insight"]?.metricSavings,
      }),
    )
  } finally {
    await browser.close()
  }
}
