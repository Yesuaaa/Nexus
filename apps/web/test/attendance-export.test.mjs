import assert from "node:assert/strict"
import { test } from "node:test"
import {
  attendanceCsv,
  readAllWorkdays,
} from "../src/features/attendance/model/attendance-export.ts"
import { mayHaveMissedClockOut } from "../src/features/attendance/model/attendance.ts"

const workday = (change = {}) => ({
  employeeId: "employee-1",
  workDate: "2026-11-13",
  timeZone: "Asia/Manila",
  employee: { fullName: "Ana Peña", department: { name: "Design" } },
  sessions: [],
  workedMilliseconds: 460 * 60_000,
  requiredMinutes: 450,
  excessRequiresReview: false,
  approvedLeaveMinutes: 0,
  ...change,
})

test("the time log file opens correctly in Excel and rounds hours", () => {
  const csv = attendanceCsv([workday()])
  assert.ok(csv.startsWith('﻿"Workday",'))
  const row = csv.split("\r\n")[1]
  assert.match(row, /"Ana Peña","Design"/)
  assert.match(row, /"7\.67","7\.5","false","0"/)
})

test("clock times are written in the workday's own time zone", () => {
  const session = {
    startedAt: "2026-11-13T00:00:00.000Z",
    endedAt: "2026-11-13T08:30:00.000Z",
    suspendedAt: null,
    breaks: [],
  }
  const open = { ...session, startedAt: "2026-11-13T16:05:00Z", endedAt: null }
  const row = attendanceCsv([workday({ sessions: [session, open] })]).split(
    "\r\n",
  )[1]
  assert.ok(
    row.includes('"2026-11-13 08:00; 2026-11-14 00:05","2026-11-13 16:30; "'),
    row,
  )
})

test("names that look like spreadsheet formulas are exported as text", () => {
  for (const fullName of ["=1+1", " +SUM(A1)", "@cmd", "-2+3"]) {
    const csv = attendanceCsv([
      workday({ employee: { fullName, department: null } }),
    ])
    assert.ok(csv.includes(`"'${fullName}"`), fullName)
  }
  assert.ok(
    attendanceCsv([
      workday({ employee: { fullName: 'Ana "AJ"', department: null } }),
    ]).includes('"Ana ""AJ"""'),
  )
})

test("the export reads every page and keeps one row per workday", async () => {
  const rows = Array.from({ length: 5 }, (_, index) =>
    workday({ workDate: `2026-11-0${index + 1}` }),
  )
  const pages = { 1: rows.slice(0, 2), 2: rows.slice(1, 4), 3: rows.slice(4) }
  const read = []
  const days = await readAllWorkdays(async (page) => {
    read.push(page)
    return { total: 5, pageSize: 2, workdays: pages[page] }
  })
  assert.deepEqual(read, [1, 2, 3])
  assert.deepEqual(
    days.map((day) => day.workDate),
    rows.map((day) => day.workDate),
  )
  assert.deepEqual(
    await readAllWorkdays(async () => ({
      total: 0,
      pageSize: 200,
      workdays: [],
    })),
    [],
  )
  await assert.rejects(
    readAllWorkdays(async (page) => {
      if (page === 2) throw new Error("Unavailable")
      return { total: 5, pageSize: 2, workdays: pages[page] }
    }),
    /Unavailable/,
  )
})

test("a missed clock-out is only suggested once the shift is over", () => {
  const open = {
    activeSessionId: "session-1",
    workDate: "2026-11-13",
    timeZone: "Asia/Manila",
    schedule: null,
  }
  const at = (value) => Date.parse(value)
  assert.equal(mayHaveMissedClockOut(open, at("2026-11-13T23:59Z")), true)
  assert.equal(mayHaveMissedClockOut(open, at("2026-11-13T23:59+08:00")), false)
  assert.equal(mayHaveMissedClockOut(open, at("2026-11-14T00:00+08:00")), true)
  assert.equal(
    mayHaveMissedClockOut(
      { ...open, activeSessionId: null },
      at("2026-11-15T00:00+08:00"),
    ),
    false,
  )
  const overnight = {
    ...open,
    schedule: {
      startsAt: "2026-11-13T14:00:00Z",
      endsAt: "2026-11-13T22:00:00Z",
    },
  }
  assert.equal(
    mayHaveMissedClockOut(overnight, at("2026-11-13T21:00:00Z")),
    false,
  )
  assert.equal(
    mayHaveMissedClockOut(overnight, at("2026-11-13T22:00:01Z")),
    true,
  )
})
