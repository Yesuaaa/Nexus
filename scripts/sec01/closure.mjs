import { benchmark } from "./benchmark.mjs"
import { createHash, randomUUID } from "node:crypto"
import assert from "node:assert/strict"
export async function run({
  sql,
  liveChecks,
  lane,
  node,
  actors,
  d,
  members,
  verify,
}) {
  liveChecks()
  const counts = sql(
    `SELECT (SELECT count(*) FROM "ServiceRequest"),(SELECT count(*) FROM "AttendanceWorkSession"),(SELECT count(*) FROM "AttendanceWorkday"),(SELECT count(*) FROM "LeaveDecision"),(SELECT count(*) FROM "PayrollPeriod"),(SELECT sum("netAmount") FROM "PayrollRunItem"),(SELECT sum(total) FROM "Invoice"),(SELECT count(*) FROM "AttendanceAudit")`,
  )
  console.log("DATA", counts)
  assert.equal(
    counts.split("|").slice(0, 7).join("|"),
    "242|119|119|3|11|836000.00|60000.00",
  )
  assert(Number(counts.split("|").at(-1)) > 0)
  if (lane === "populated-ui") return
  const digest = (q) => createHash("sha256").update(sql(q)).digest("hex")
  const fixed = () =>
    digest(
      [
        "LeaveDecision",
        "LeaveRequestDay",
        "LeaveRequest",
        "PayrollRunItem",
        "PayrollRunCalculation",
        "PayrollPeriod",
        "Invoice",
        "AttendanceWorkSession",
        "AttendanceWorkday",
      ]
        .map((t) => 'SELECT row_to_json(r) FROM "' + t + '" r ORDER BY id;')
        .join(""),
    )
  const start = fixed()
  const check = (name, expected, actual) => {
    const pass = JSON.stringify(expected) === JSON.stringify(actual)
    if (!pass) process.exitCode = 1
    console.log("CHECK", JSON.stringify({ name, expected, actual, pass }))
  }
  const request = (path, token, body, method = body ? "POST" : "GET") => {
    const raw = node(
      "observer",
      `(async()=>{await new Promise(r=>setTimeout(r,270));const r=await fetch("http://127.0.0.1:5173/api/"+${JSON.stringify(path)},{method:"${method}",signal:AbortSignal.timeout(4000),redirect:"error",headers:{"Content-Type":"application/json",...(${!!token}?{Authorization:"Bearer "+${JSON.stringify(token)}}:{})},body:${JSON.stringify(JSON.stringify(body))}}); console.log(JSON.stringify({status:r.status,b:await r.json().catch(()=>({}))}))})().catch(()=>process.exitCode=1)`,
    )
    return JSON.parse(raw)
  }
  const login = (k) => {
    let a = actors.find((a) => a.id === k)
    let r = request("auth/login", null, {
      email: a.email,
      password: a.password,
    })
    assert(r.status === 200 && r.b.user.id === k && r.b.token)
    return r.b
  }
  const sessions = {}
  const get = (k) => (sessions[k] ??= login(k))
  const call = (k, path, body, method) =>
    request(path, get(k).token, body, method)
  const state = () =>
    sql(
      `SELECT status,"verifiedById","reviewedById" FROM "AttendanceAdjustment" ORDER BY id;SELECT count(*) FROM "AttendanceAudit"`,
    )
  const review = (k, key, status, error, stage) => {
    const prev = state()
    const r = call(k, "attendance/adjustments/" + key + "/review", {
      decision: "APPROVED",
      note: "Review recorded overtime",
    })
    const after = state()
    check(
      k + " review " + (key === "legacy" ? "overlap" : "adjacent"),
      [status, error, stage, true],
      [
        r.status,
        r.b.error,
        r.b.adjustment?.status,
        status === 200 ? after !== prev : after === prev,
      ],
    )
    console.log("STATE", after.replaceAll("\n", "/"))
  }
  if (lane === "relationships") {
    const extra = () =>
      digest(
        [
          "Project",
          "ProjectStaff",
          "ServiceRequestMessage",
          "RequestConversation",
        ]
          .map((t) => 'SELECT row_to_json(r) FROM "' + t + '" r ORDER BY id;')
          .join(""),
      )
    const original = extra()
    for (const k of ["c1", "c2", "h1", "h2", "s1", "r1"]) {
      const { status, b } = call(k, "request-conversations/thread")
      const ok = k === "c1" || k === "h1"
      check(
        "thread " + k,
        [ok ? 200 : 404, true],
        [
          status,
          ok
            ? b.conversation?.id === "thread" &&
              b.messages?.length === 1 &&
              b.messages[0].body === "Synthetic meeting"
            : b.error === "Conversation not found" && !b.messages,
        ],
      )
    }
    const roster = call("h1", "workload?week=2026-12-07")
    check(
      "assigned staff",
      [200, true, true],
      [
        roster.status,
        JSON.stringify(roster.b).includes("alloc"),
        !JSON.stringify(roster.b).includes("Person s2"),
      ],
    )
    const denial = call(
      "h1",
      "workload/assignment",
      {
        projectId: "proj",
        employeeId: "es2",
        weeklyHours: 8,
        week: "2026-12-07",
        endDate: "2026-12-31",
      },
      "PUT",
    )
    check(
      "cross department allocation",
      [409, "Choose active department staff with an active login", true],
      [denial.status, denial.b.error, extra() === original],
    )
    const role = (k, role) =>
      call("r1", "users/" + k + "/role", { role }, "PATCH")
    check("head reassignment prerequisite", 409, role("h1", "USER").status)
    const before = get("c2")
    for (const roleName of ["SUPERADMIN", "USER"]) {
      const result = role("c2", roleName)
      const me = request("auth/me", before.token)
      check(
        "role " + roleName,
        [
          200,
          roleName,
          roleName,
          200,
          roleName,
          roleName === "USER" ? 403 : 200,
        ],
        [
          result.status,
          result.b.user?.role,
          sql(`select role from "User" where id='c2'`),
          me.status,
          me.b.user?.role,
          call("c2", "users").status,
        ],
      )
    }
    check(
      "role audits",
      "2",
      sql(
        `select count(*) from "AccountManagementChange" where action='ROLE_CHANGED'`,
      ),
    )
    const stop = JSON.parse(
      node(
        "observer",
        `(async()=>{let a=new AbortController(),t=performance.now();const f=()=>fetch('http://127.0.0.1:5173/api/client/service-requests',{headers:{Authorization:'Bearer '+${JSON.stringify(get("c1").token)}},signal:a.signal,redirect:'error'});let r=f();setTimeout(()=>a.abort(),1);try{await r}catch(e){console.log(JSON.stringify([e.name,performance.now()-t]))}})()`,
      ),
    )
    console.log("ABORT", JSON.stringify(stop))
    const now = Date.now()
    check(
      "cancel and recover",
      ["AbortError", 200, true],
      [stop[0], call("c1", "auth/me").status, extra() === original],
    )
    console.log("restored ms", Date.now() - now)
    check("protected history", start, fixed())
    return
  }
  if (lane === "contracts") {
    review("m1", "legacy", 403, "Attendance management access is required")
    const access = call("r1", "users/m1/access").b.access
    const patchAccess = (previousAccess, access) =>
      call("r1", "users/m1/access", { access, previousAccess }, "PATCH")
    const grant = patchAccess(access, [
      ...new Set([
        ...access,
        "workforce-requests:read",
        "workforce-requests:edit",
      ]),
    ])
    check(
      "grant workforce",
      [200, true],
      [
        grant.status,
        sql(
          `select "adminPageAccess"::text from "User" where id='m1'`,
        ).includes("workforce-requests:edit"),
      ],
    )
    review(
      "m1",
      "legacy",
      409,
      "Overtime overlaps approved leave. Ask HR to reconcile the leave first.",
    )
    review(
      "r1",
      "legacy",
      409,
      "Department Head verification and independent admin approval are required",
    )
    const body = {
      type: "OVERTIME",
      sessionId: "es1-21",
      startedAt: "2026-11-23T23:00:00+08:00",
      endedAt: "2026-11-24T00:00:00+08:00",
      reason: "Overnight adjustment",
      requestKey: randomUUID(),
    }
    const sub = call("s1", "attendance/adjustments", body)
    check(
      "adjacent submission",
      [201, "PENDING", 60],
      [sub.status, sub.b.adjustment?.status, sub.b.adjustment?.overtimeMinutes],
    )
    if (sub.status === 201) {
      const key = sub.b.adjustment.id
      assert(/^[a-zA-Z0-9_-]+$/.test(key))
      const before = state(),
        duplicate = call("s1", "attendance/adjustments", body)
      check(
        "single adjustment on retry",
        [1, true],
        [
          Number(
            sql(
              `SELECT count(*) FROM "AttendanceAdjustment" WHERE "requestKey"='${body.requestKey}'`,
            ),
          ),
          state() === before,
        ],
      )
      check("duplicate status", 201, duplicate.status)
      review("h2", key, 404, "Adjustment not found")
      review(
        "m1",
        key,
        403,
        "Department Head verification is required before HR review",
      )
      review(
        "r1",
        key,
        409,
        "Department Head verification and independent admin approval are required",
      )
      review("h1", key, 200, undefined, "VERIFIED")
      review(
        "r1",
        key,
        409,
        "Department Head verification and independent admin approval are required",
      )
      review("m1", key, 200, undefined, "APPROVED")
      check(
        "stored decision",
        "APPROVED|h1|m1|60",
        sql(
          `select status,"verifiedById","reviewedById","overtimeMinutes" from "AttendanceAdjustment" where id='${key}'`,
        ),
      )
      check(
        "audit transitions",
        "INSERT|s1|PENDING/UPDATE|h1|VERIFIED/UPDATE|m1|APPROVED",
        sql(
          `select action,"actorId","after"->>'status' from "AttendanceAudit" where "entityId"='${key}' order by "createdAt"`,
        ).replaceAll("\n", "/"),
      )
    }

    if (grant.status === 200) {
      check("restore grants", 200, patchAccess(grant.b.access, access).status)
      review("m1", "legacy", 403, "Insufficient page permissions")
    }
    check("protected history", start, fixed())
    return
  }
  if (lane === "closure") {
    for (const [k, path, exp] of [
      ["c1", "request-workflows/qa-one", 200],
      ["c2", "request-workflows/qa-one", 404],
      ["c1", "request-workflows/qa-two", 404],
      ["c2", "request-workflows/qa-two", 200],
      ["h2", "request-workflows/qa-one", 404],
      ["h1", "attendance/employees/es1/history", 200],
      ["h2", "attendance/employees/es1/history", 404],
      ["s2", "attendance/employees/es1/history", 403],
      ["m1", "billing/invoices", 403],
      ["m1", "payroll/runs", 403],
      ["m2", "users/c1", 403],
    ]) {
      const { status, b } = call(k, path)
      check(
        k + " " + path,
        [exp, true],
        [
          status,
          exp === 200
            ? path.startsWith("request")
              ? b.request?.client?.id === k &&
                !b.internal &&
                b.request?.id === path.split("/")[1]
              : b.employeeId === "es1"
            : !!b.error &&
              Object.keys(b).every((x) => ["error", "code"].includes(x)),
        ],
      )
    }
    check(
      "self status",
      403,
      call("r1", "users/r1/status", { isActive: false }, "PATCH").status,
    )
    check(
      "self role",
      403,
      call("r1", "users/r1/role", { role: "ADMIN" }, "PATCH").status,
    )
    liveChecks()
    const count = (k) =>
      sql(
        `select count(distinct s.id),count(t.id),count(t."consumedAt") from "Session" s left join "RefreshToken" t on t."sessionId"=s.id where s."userId"='${k}'`,
      )
    const c = get("c2")
    check("initial c2", "1|1|0", count("c2"))
    const rotate = request("auth/refresh", null, {
      refreshToken: c.refreshToken,
    })
    check(
      "rotation",
      [200, true, "1|2|1"],
      [
        rotate.status,
        !!rotate.b.refreshToken && rotate.b.refreshToken !== c.refreshToken,
        count("c2"),
      ],
    )
    const second = login("c2")
    const old = actors.find((x) => x.id === "c2")
    const next = "Synthetic!aA1" + randomUUID()
    const change = request("auth/change-password", second.token, {
      currentPassword: old.password,
      newPassword: next,
    })
    check(
      "password preserves sessions",
      [204, 200, 200, "2|3|1"],
      [
        change.status,
        request("auth/me", rotate.b.token).status,
        request("auth/me", second.token).status,
        count("c2"),
      ],
    )
    if (change.status === 204) old.password = next
    check(
      "revoke all",
      [204, "0|0|0", 401],
      [
        request("auth/sessions/revoke-all", second.token, {}).status,
        count("c2"),
        request("auth/me", rotate.b.token).status,
      ],
    )
    const exp = login("c2")
    sql(
      `update "Session" set "expiresAt"=now()-interval '1 second' where "userId"='c2'`,
    )
    check(
      "absolute expiry",
      [401, 401],
      [
        request("auth/me", exp.token).status,
        request("auth/refresh", null, { refreshToken: exp.refreshToken })
          .status,
      ],
    )
    console.log("expired storage", count("c2"))
    const active = login("c2")
    try {
      const off = call("r1", "users/c2/status", { isActive: false }, "PATCH")
      check(
        "deactivate",
        [200, 401, 403, "0|0|0"],
        [
          off.status,
          request("auth/me", active.token).status,
          request("auth/login", null, { email: old.email, password: next })
            .status,
          count("c2"),
        ],
      )
    } finally {
      check(
        "restore active",
        200,
        call("r1", "users/c2/status", { isActive: true }, "PATCH").status,
      )
    }
    const restored = login("c2")
    check(
      "logout",
      [204, "0|0|0"],
      [request("auth/logout", restored.token, {}).status, count("c2")],
    )
    liveChecks()
    check("protected history", start, fixed())
    return
  }
  await benchmark({
    sql,
    d,
    members,
    liveChecks,
    get,
    verify,
    fixed,
    start,
    call,
  })
}
