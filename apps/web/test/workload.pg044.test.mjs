import assert from "node:assert/strict"
import { test } from "node:test"
import { getWorkloadMetrics } from "../src/features/workload/model/workload.ts"

test("PG-044-T004 rounds utilization and preserves raw overload and unknown states", () => {
  const measure = (scheduledHours, timeOffHours, ...hours) =>
    getWorkloadMetrics({
      status: "ACTIVE",
      capacity: { scheduledHours, timeOffHours },
      assignments: hours.map((weeklyHours) => ({ weeklyHours })),
    })
  for (const [assigned, utilization, availability] of [
    [0.125, 1, "Available"],
    [17.8, 89, "Available"],
    [20, 100, "Near capacity"],
    [20.01, 100, "Overloaded"],
  ]) {
    assert.deepEqual(measure(22, 2, assigned), {
      capacity: 20,
      assigned,
      utilization,
      availability,
      unknown: false,
    })
  }
  assert.deepEqual(measure(8, 8), {
    capacity: 0,
    assigned: 0,
    utilization: null,
    availability: "Unavailable",
    unknown: false,
  })
  assert.deepEqual(measure(8, 8, 1), {
    capacity: 0,
    assigned: 1,
    utilization: null,
    availability: "Overloaded",
    unknown: false,
  })
  assert.deepEqual(measure(22, 2, 3.25, 2.75, null), {
    capacity: 20,
    assigned: 6,
    utilization: 30,
    availability: "Needs setup",
    unknown: true,
  })
  assert.deepEqual(measure(22, 2, 17.9), {
    capacity: 20,
    assigned: 17.9,
    utilization: 90,
    availability: "Near capacity",
    unknown: false,
  })
})
