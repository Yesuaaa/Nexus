import { spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
export async function benchmark({
  sql,
  d,
  members,
  liveChecks,
  get,
  verify,
  fixed,
  start,
  call,
}) {
  const queries = [
    [
      "range",
      `select count(*),sum(extract(epoch from ("endedAt"-"startedAt"))/60)::int from "AttendanceWorkSession" s join "AttendanceWorkday" w on w.id=s."workdayId" where w."employeeId"='es1' and w."workDate" between '2026-11-02' and '2026-12-11'`,
      "29|14460",
    ],
    [
      "periods",
      `select count(*),sum(i."netAmount") from "PayrollRunItem" i join "PayrollRunCalculation" c on c.id=i."calculationId" join "PayrollRun" r on r.id=c."runId" join "PayrollPeriod" p on p.id=r."periodId" where p."endDate"<='2026-11-30' and i."employeeId"='es1'`,
      "11|209000.00",
    ],
    [
      "billing",
      `select count(*),sum(total) from "Invoice" where "clientId"='c1' and status='DRAFT'`,
      "24|30000.00",
    ],
    [
      "department",
      `select count(distinct e.id),count(s.id) from "Employee" e join "AttendanceWorkSession" s on e.id=s."employeeId" where e."departmentId"='d1'`,
      "2|59",
    ],
    [
      "pagination",
      `select "clientId" from "ServiceRequest" where "clientId"='c1' order by "createdAt" desc,id desc offset 10 limit 10`,
      Array(10).fill("c1").join("\n"),
    ],
  ]
  for (const [name, q, expected] of queries) {
    const actual = sql("SET ROLE qa_app;" + q)
    console.log("READ", name, JSON.stringify(actual))
    assert.equal(actual, expected)
    const plan = JSON.parse(
      sql("SET ROLE qa_app;EXPLAIN(ANALYZE,BUFFERS,FORMAT JSON) " + q),
    )[0]
    console.log("PLAN", JSON.stringify({ name, plan }))
  }
  const tokens = Object.fromEntries(
    ["c1", "c2", "s1", "h1", "r1", "m2"].map((k) => [k, get(k).token]),
  )
  const stats = () => {
    const resources = d(
      "stats",
      "--no-stream",
      "--format",
      "{{.CPUPerc}} {{.MemPerc}} {{.MemUsage}}",
      members.api,
      members.db,
      members.web,
    )
    const connections = Number(
      sql("select count(*) from pg_stat_activity where usename='qa_app'"),
    )
    console.log("STATS", JSON.stringify({ resources, connections }))
    assert(
      connections < 25 &&
        resources.split("\n").length === 3 &&
        resources
          .split("\n")
          .every((x) => parseFloat(x) < 95 && parseFloat(x.split(" ")[1]) < 90),
    )
  }
  for (const stage of [1, 2]) {
    liveChecks()
    assert.equal(fixed(), start)
    stats()
    const child = spawn(
      "docker",
      [
        "--context",
        "desktop-linux",
        "exec",
        "-i",
        members.observer,
        "node",
        "-",
      ],
      { timeout: 40000, stdio: ["pipe", "pipe", "ignore"] },
    )
    let lines = ""
    child.stdout.on("data", (b) => (lines += b))
    const exit = new Promise((resolve) => child.once("close", resolve))
    child.stdin.end(
      readFileSync("scripts/sec01/series.cjs", "utf8") +
        "\nmodule.exports(" +
        JSON.stringify(tokens) +
        "," +
        stage +
        ").catch(()=>process.exitCode=1)",
    )
    try {
      while (child.exitCode === null && child.signalCode === null) {
        await new Promise((r) => setTimeout(r, 900))
        verify()
        stats()
      }
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill()
    }
    console.log(lines.trim())
    assert.equal(await exit, 0)
    const rows = lines
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l.slice(7)))
    assert(
      rows.length === (stage === 1 ? 10 : 1) &&
        rows.every((r) => r.times.length === stage * 6 && !r.mismatch),
    )
    liveChecks()
    assert.equal(fixed(), start)
    assert.equal(call("c1", "auth/me").b.user.id, "c1")
    assert.equal(call("c2", "auth/me").b.user.id, "c2")
    console.log("STAGE", stage, "verified", start)
  }
  console.log(
    "PGSTATS",
    sql(
      "select sum(calls),round(sum(total_exec_time)::numeric,3) from pg_stat_statements where userid='qa_app'::regrole",
    ),
  )
}
