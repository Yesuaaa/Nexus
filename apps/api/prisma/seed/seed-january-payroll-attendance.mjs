import pg from "pg"

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error("Set DATABASE_URL for local nexus_dev")

const target = new URL(connectionString)
if (
  !["postgres:", "postgresql:"].includes(target.protocol) ||
  target.hostname !== "127.0.0.1" ||
  target.port !== "5434" ||
  target.pathname !== "/nexus_dev" ||
  [...target.searchParams].some(
    ([key, value]) => key !== "sslmode" || value !== "disable",
  ) ||
  process.env.NODE_ENV === "production"
) {
  throw new Error("This fixture requires local nexus_dev at 127.0.0.1:5434")
}

const employees = ["EXP-DEV-HEAD", "EXP-DEV-STAFF"]
const database = new pg.Client({ connectionString })
await database.connect()

try {
  await database.query("BEGIN")
  await database.query("SET LOCAL lock_timeout = '5s'")
  const {
    rows: [identity],
  } = await database.query("SELECT current_database() AS name")
  if (identity.name !== "nexus_dev") throw new Error("Unexpected database")

  await database.query(`
    SELECT set_config('app.attendance_reason', 'January 2027 local payroll fixture', true)
  `)
  const starts = await database.query(
    `UPDATE "Employee" e
     SET "startDate" = p."startDate"::date::timestamp, "updatedAt" = now()
     FROM "PayrollEmploymentPeriod" p
     WHERE p."employeeId" = e.id AND p."lastEmployedDate" IS NULL
       AND e."employeeId" = ANY($1) AND e."startDate" IS NULL`,
    [employees],
  )
  const assignments = await database.query(`
    INSERT INTO "AttendancePolicyAssignment" (id, "employeeId", "policyId", "effectiveFrom")
    SELECT 'local-payroll-2027-head-assignment', e.id, a."policyId", DATE '2027-01-01'
    FROM "Employee" e
    JOIN "AttendancePolicyAssignment" a ON a."employeeId" = e.id
    JOIN "AttendancePolicy" p ON p.id = a."policyId"
    WHERE e."employeeId" = 'EXP-DEV-HEAD' AND a."effectiveUntil" = DATE '2027-01-01'
      AND a."cancelledAt" IS NULL AND p."archivedAt" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "AttendancePolicyAssignment" existing
        WHERE existing."employeeId" = e.id AND existing."cancelledAt" IS NULL
          AND (existing."effectiveUntil" IS NULL OR existing."effectiveUntil" > DATE '2027-01-01')
      )
    ON CONFLICT (id) DO NOTHING
  `)

  const januaryAssignments = `
    FROM "Employee" e
    CROSS JOIN generate_series(TIMESTAMP '2027-01-01', TIMESTAMP '2027-01-31', INTERVAL '1 day') d(day)
    JOIN "AttendancePolicyAssignment" a ON a."employeeId" = e.id
      AND a."cancelledAt" IS NULL AND a."effectiveFrom" <= d.day
      AND (a."effectiveUntil" IS NULL OR a."effectiveUntil" > d.day)
  `
  const coverage = await database.query(
    `SELECT e."employeeId", count(*)::int AS days,
       count(DISTINCT d.day)::int AS distinct_days
     ${januaryAssignments}
     WHERE e."employeeId" = ANY($1) AND e."startDate" <= TIMESTAMP '2027-01-01'
     GROUP BY e."employeeId"`,
    [employees],
  )
  if (
    coverage.rowCount !== employees.length ||
    coverage.rows.some(
      ({ days, distinct_days }) => days !== 31 || distinct_days !== 31,
    )
  ) {
    throw new Error(
      "Both demo employees need one policy covering each January workdate",
    )
  }

  // The attendance insert trigger creates the workday from the effective policy.
  const sessions = await database.query(
    `WITH expected AS (
       SELECT e.id AS employee, d.day::date AS day, p."timeZone",
         pd."requiredMinutes",
         CASE WHEN p."unpaidBreaksEnabled" AND pd."requiredMinutes" >= 480
           THEN 60 ELSE 0 END AS break_minutes
       ${januaryAssignments}
       JOIN "AttendancePolicy" p ON p.id = a."policyId"
       JOIN "AttendancePolicyDay" pd ON pd."policyId" = p.id
         AND pd.weekday = extract(dow FROM d.day)
         AND pd."isWorkingDay" AND pd."requiredMinutes" > 0
       WHERE e."employeeId" = ANY($1)
     )
     INSERT INTO "AttendanceWorkSession" (id, "employeeId", "startedAt", "endedAt")
     SELECT 'local-payroll-2027-' || employee || '-' || day, employee,
       (day + TIME '09:00') AT TIME ZONE "timeZone",
       (day + TIME '09:00' + make_interval(mins => "requiredMinutes" + break_minutes))
         AT TIME ZONE "timeZone"
     FROM expected x
     WHERE NOT EXISTS (
       SELECT 1 FROM "AttendanceWorkSession" s
       JOIN "AttendanceWorkday" w ON w.id = s."workdayId"
       WHERE s."employeeId" = x.employee AND w."workDate" = x.day
     )
     ON CONFLICT (id) DO NOTHING`,
    [employees],
  )
  const breaks = await database.query(
    `INSERT INTO "AttendanceBreak" (id, "sessionId", "startedAt", "endedAt", "isPaid")
     SELECT 'break-' || s.id, s.id, s."startedAt" + INTERVAL '3 hours',
       s."startedAt" + INTERVAL '4 hours', false
     FROM "AttendanceWorkSession" s
     JOIN "AttendanceWorkday" w ON w.id = s."workdayId"
     JOIN "Employee" e ON e.id = s."employeeId"
     WHERE e."employeeId" = ANY($1)
       AND w."workDate" BETWEEN DATE '2027-01-01' AND DATE '2027-01-31'
       AND s.id = 'local-payroll-2027-' || e.id || '-' || w."workDate"
       AND w."unpaidBreaksEnabled" AND w."requiredMinutes" >= 480
     ON CONFLICT (id) DO NOTHING`,
    [employees],
  )

  await database.query("COMMIT")
  console.log("January 2027 payroll attendance fixture", {
    startDatesFilled: starts.rowCount,
    assignmentsCreated: assignments.rowCount,
    sessionsCreated: sessions.rowCount,
    breaksCreated: breaks.rowCount,
  })
} catch (error) {
  await database.query("ROLLBACK")
  throw error
} finally {
  await database.end()
}
