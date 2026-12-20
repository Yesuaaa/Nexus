// Hard interlock. No network module, target argument or environment override.
// Preserve the historical proposal in checkpoint-01.json for review only.
export default function () {
  throw new Error("SEC-01 blocked. No attested observer or approved runtime.")
}
