module.exports = async (tokens, stage) => {
  const cases = [
    [
      "c1",
      "client/service-requests?page=2&search=Series",
      (x) =>
        x.page === 2 &&
        x.total === 120 &&
        x.requests.length === 10 &&
        x.requests.every((r) => r.title.endsWith("c1")),
    ],
    [
      "h1",
      "request-inbox?view=all&page=2&search=Synthetic",
      (x) =>
        x.total === 242 &&
        x.department.id === "d1" &&
        x.serviceRequests.length === 10 &&
        x.page === 2,
    ],
    [
      "h1",
      "workload?week=2026-12-07",
      (x) =>
        JSON.stringify(x).includes("Person s1") &&
        !JSON.stringify(x).includes("Person s2"),
    ],
    [
      "s1",
      "attendance/me/history?from=2026-11-02&to=2026-12-11",
      (x) =>
        x.employeeId === "es1" &&
        x.workdays.length > 0 &&
        x.workdays.every((d) => d.employeeId === "es1"),
    ],
    [
      "s1",
      "attendance/me/overview?from=2026-11-02&to=2026-12-11",
      (x) =>
        x.scope === "PERSONAL" &&
        x.checkIns.total === 29 &&
        x.checkIns.closed === 29,
    ],
    [
      "m2",
      "payroll/periods?year=2026&page=2",
      (x) => x.total === 11 && x.rows.length === 1 && x.rows[0].id === "p1",
    ],
    [
      "m2",
      "payroll/overview?periods=12",
      (x) =>
        x.scope.periods === 11 &&
        x.approvedNet === "0.00" &&
        x.approvedRuns === 0,
    ],
    [
      "m2",
      "billing/invoices?status=DRAFT&clientId=c1&page=2",
      (x) =>
        x.total === 24 &&
        x.rows.length === 10 &&
        x.rows.every(
          (r) =>
            r.clientId === "c1" &&
            r.status === "DRAFT" &&
            Number(r.total) === 1250,
        ),
    ],
    [
      "m2",
      "billing/overview",
      (x) => x.totals.invoiced === "0.00" && x.totals.collected === "0.00",
    ],
    ["r1", "users", (x) => x.users.length === 9 && x.total === 9],
  ]
  for (const [actor, path, valid] of stage === 2 ? cases.slice(0, 1) : cases) {
    const out = { actor, path, stage, times: [], codes: [] }
    const start = performance.now()
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, stage === 1 ? 350 : 700))
      const result = await Promise.all(
        Array.from({ length: stage }, async (_, v) => {
          const key = v ? "c2" : actor
          const t = performance.now()
          const r = await fetch("http://127.0.0.1:5173/api/" + path, {
            headers: { Authorization: "Bearer " + tokens[key] },
            signal: AbortSignal.timeout(4000),
            redirect: "error",
          })
          const b = await r.json()
          const ms = performance.now() - t
          let ok
          try {
            ok =
              r.status === 200 &&
              (v
                ? b.total === 120 &&
                  b.page === 2 &&
                  b.requests.length === 10 &&
                  b.requests.every((a) => a.title.endsWith("c2"))
                : valid(b))
          } catch {
            ok = false
          }
          return {
            ms: +ms.toFixed(2),
            code: r.status,
            ok,
            shape: ok
              ? null
              : [
                  Object.keys(b),
                  b.total,
                  b.checkIns?.total,
                  Object.keys(b.workdays?.[0] ?? {}),
                  b.rows?.length,
                ],
          }
        }),
      )
      for (const r of result) {
        out.codes.push(r.code)
        if (r.ok) out.times.push(r.ms)
        else out.mismatch = r.shape
      }
      if (out.mismatch) break
    }
    out.elapsed = +(performance.now() - start).toFixed(2)
    console.log("SERIES", JSON.stringify(out))
    if (out.mismatch) return
  }
}
