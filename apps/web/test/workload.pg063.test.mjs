import assert from "node:assert/strict"
import { test } from "node:test"
import { getWorkloadMetrics } from "../src/features/workload/model/workload.ts"

const capacity = (scheduledHours, timeOffHours = 0) => ({
  scheduledHours,
  timeOffHours,
})

test("PG-063 T005 observes independent weekly workload boundaries", async (t) => {
  const lanes = [
    ["V050", "ACTIVE", capacity(40, 8), [10], 32, 10, false, 31, "Available"],
    ["V051", "ACTIVE", null, [6], null, 6, false, null, "Needs setup"],
    ["V052", "ACTIVE", capacity(10), [3, null], 10, 3, true, 30, "Needs setup"],
    ["V053", "ON_LEAVE", null, [null], null, 0, true, null, "On leave"],
    ["V054", "INACTIVE", capacity(10), [15], 10, 15, false, 150, "Inactive"],
    ["V055", "ACTIVE", capacity(8, 8), [], 0, 0, false, null, "Unavailable"],
    ["V056", "ACTIVE", capacity(8, 8), [1], 0, 1, false, null, "Overloaded"],
    [
      "V057",
      "ACTIVE",
      capacity(20),
      [17.898],
      20,
      17.898,
      false,
      89,
      "Available",
    ],
    [
      "V058",
      "ACTIVE",
      capacity(20),
      [17.9],
      20,
      17.9,
      false,
      90,
      "Near capacity",
    ],
    ["V059", "ACTIVE", capacity(20), [20], 20, 20, false, 100, "Near capacity"],
    [
      "V060",
      "ACTIVE",
      capacity(20),
      [20.01],
      20,
      20.01,
      false,
      100,
      "Overloaded",
    ],
    ["V061", "ACTIVE", capacity(8, 9), [], 0, 0, false, null, "Unavailable"],
  ]
  for (const lane of lanes) {
    const [
      id,
      status,
      recorded,
      hours,
      net,
      assigned,
      unknown,
      utilization,
      availability,
    ] = lane
    const metrics = getWorkloadMetrics({
      status,
      capacity: recorded,
      assignments: hours.map((weeklyHours) => ({ weeklyHours })),
    })
    await t.test(`${id} A014 capacity and assignment sum`, () => {
      assert.deepEqual(
        [metrics.capacity, metrics.assigned, metrics.unknown],
        [net, assigned, unknown],
      )
    })
    await t.test(`${id} A015 utilization`, () => {
      assert.equal(metrics.utilization, utilization)
    })
    await t.test(`${id} A016 classification`, () => {
      assert.equal(metrics.availability, availability)
    })
  }
})
