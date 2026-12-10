import { mixedOptions } from "./mixed.js"

export { inbox, setup, submissions, teardown, workspaces } from "./mixed.js"

export const options = mixedOptions([
  { name: "baseline", multiplier: 1 },
  { name: "double", multiplier: 2 },
  { name: "quadruple", multiplier: 4 },
  { name: "recovery", multiplier: 1 },
])
