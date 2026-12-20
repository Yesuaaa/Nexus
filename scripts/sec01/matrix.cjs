module.exports.run = async function run(actors) {
  const call = async (path, opts = {}) => {
    await new Promise((resolve) => setTimeout(resolve, 300))
    const res = await fetch("http://127.0.0.1:5173/api/" + path, {
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      ...opts,
    })
    return { status: res.status, body: await res.json() }
  }
  for (const a of [null, ...actors]) {
    const key = a?.id ?? "anon"
    const headers = {}
    if (a) {
      const login = await call("auth/login", {
        method: "POST",
        body: JSON.stringify({ email: a.email, password: a.password }),
        headers: { "content-type": "application/json" },
      })
      if (login.status !== 200 || login.body.user.id !== key)
        throw Error("identity")
      headers.Authorization = "Bearer " + login.body.token
    }
    const head = key.startsWith("h"),
      finance = ["m2", "r1"].includes(key)
    const cases = [
      [
        "auth/me",
        true,
        (b) =>
          b.user.id === key &&
          b.user.isActive &&
          b.user.role === a.role &&
          b.user.departmentId === a.dept &&
          (b.user.headOf?.id ?? null) === (head ? a.dept : null),
      ],
      [
        "auth/settings",
        true,
        (b) => b.sessions.filter((s) => s.current === true).length === 1,
      ],
      ["users", key === "r1", (b) => b.total === 9 && b.users.length === 9],
      [
        "client/service-requests",
        key.startsWith("c"),
        (b) =>
          b.total === 1 &&
          b.requests[0].title === "Synthetic " + key &&
          b.requests.length === 1,
      ],
      [
        "request-inbox",
        head,
        (b) => b.department.id === a.dept && b.total === (key === "h1" ? 2 : 0),
      ],
      [
        "workload?week=2026-12-14",
        head,
        (b) =>
          JSON.stringify(b).includes("Person s" + key[1]) &&
          !JSON.stringify(b).includes("Person s" + (key === "h1" ? "2" : "1")),
      ],
      ["payroll/overview", finance, (b) => b.scope.periods === 0],
      ["billing/overview", finance, (b) => b.totals.invoiced === "0.00"],
    ]
    const results = []
    for (const [path, ok, predicate] of cases) {
      const expected = !a ? 401 : ok ? 200 : 403
      const { status, body } = await call(path, { headers })
      let fields
      try {
        fields =
          status === expected &&
          (expected === 200
            ? predicate(body)
            : typeof body.error === "string" &&
              Object.keys(body).every((k) => ["error", "code"].includes(k)))
      } catch {
        fields = false
      }
      results.push([expected, status, fields])
    }
    console.log("MATRIX", JSON.stringify({ key, results }))
  }
}
