module.exports.run = async function run(actors) {
  const base = "http://127.0.0.1:5173/api/"
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  async function call(path, options = {}) {
    await sleep(260)
    const start = performance.now()
    const r = await fetch(base + path, {
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      ...options,
    })
    const body = await r.json()
    return { body, status: r.status, ms: performance.now() - start }
  }
  const login = (body) =>
    call("auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  for (const [name, input, status, message] of [
    ["required", {}, 400, "Provide a valid email and password"],
    [
      "invalid",
      { email: actors[0].email, password: "synthetic-wrong" },
      401,
      "Invalid email or password",
    ],
  ]) {
    const r = await login(input)
    console.log(
      JSON.stringify({
        name,
        expected: status,
        actual: r.status,
        fields: r.body.error === message && !r.body.token,
      }),
    )
  }
  const cases = [
    ["c1", "auth/me", (x) => x.user.id === "c1" && x.user.role === "USER"],
    [
      "c1",
      "client/service-requests",
      (x) =>
        x.total === 121 &&
        x.requests.length === 10 &&
        x.requests.every((v) => v.title.endsWith("c1")),
    ],
    [
      "c1",
      "client/service-requests?page=2&search=Series",
      (x) =>
        x.total === 120 &&
        x.page === 2 &&
        x.requests.length === 10 &&
        x.requests.every((v) => v.title.endsWith("c1")),
    ],
    [
      "h1",
      "request-inbox?view=all&page=2&search=Synthetic",
      (x) =>
        x.department.id === "d1" &&
        x.total === 242 &&
        x.page === 2 &&
        x.serviceRequests.length === 10,
    ],
    [
      "h1",
      "workload?week=2026-12-14",
      (x) =>
        JSON.stringify(x).includes("Person s1") &&
        !JSON.stringify(x).includes("Person s2"),
    ],
    ["s1", "attendance/me/overview", (x) => x.checkIns.total === 0],
    ["m2", "payroll/overview", (x) => x.scope.periods === 0],
    [
      "m2",
      "billing/overview",
      (x) => x.totals.invoiced === "0.00" && x.totals.collected === "0.00",
    ],
  ]
  const tokens = {}
  for (const [key, path, check] of cases) {
    const a = actors.find((x) => x.id === key)
    if (!tokens[key]) {
      const r = await login({ email: a.email, password: a.password })
      if (r.status !== 200 || r.body.user.id !== key) throw Error("identity")
      tokens[key] = r.body.token
    }
    const headers = { Authorization: "Bearer " + tokens[key] }
    const times = []
    let status = null
    const begin = performance.now()
    for (let i = 0; i < 8; i++) {
      const r = await call(path, { headers })
      status = r.status
      if (status !== 200 || !check(r.body)) break
      times.push(+r.ms.toFixed(3))
    }
    console.log(
      JSON.stringify({
        key,
        path,
        status,
        times,
        elapsed: +(performance.now() - begin).toFixed(2),
      }),
    )
  }
}
