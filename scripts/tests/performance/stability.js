import { mixedOptions } from "./mixed.js"

export { inbox, setup, submissions, teardown, workspaces } from "./mixed.js"

export const options = mixedOptions([
  { name: "baseline", multiplier: 1 },
  { name: "sustained", multiplier: 4, durationSeconds: 120 },
  { name: "recovery_early", multiplier: 1 },
  { name: "recovery_middle", multiplier: 1 },
  { name: "recovery_late", multiplier: 1 },
])
