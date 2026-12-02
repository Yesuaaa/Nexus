import assert from "node:assert/strict"
import test from "node:test"
import { localShowcasePaymentEnabled } from "../src/features/request-workflow/workflow-simulator.js"

test("production checkout requires both flags and the local nexus_dev database", () => {
  const env = {
    NODE_ENV: "production",
    WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "true",
    WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR: "true",
    DATABASE_URL: "postgresql://user:password@127.0.0.1:5433/nexus_dev",
  }
  assert.equal(localShowcasePaymentEnabled(env, "nexus_dev"), true)
  assert.equal(
    localShowcasePaymentEnabled(
      { ...env, WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR: "false" },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled(
      { ...env, WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "false" },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled(
      {
        ...env,
        DATABASE_URL: "postgresql://user:password@remote.example/nexus_dev",
      },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled(
      {
        ...env,
        DATABASE_URL:
          "postgresql://user:password@localhost/nexus_dev?host=remote.example",
      },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled(
      { ...env, DATABASE_URL: "postgresql://user:password@localhost/other" },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(localShowcasePaymentEnabled(env, "other"), false)
  assert.equal(
    localShowcasePaymentEnabled(
      { ...env, DATABASE_URL: "invalid" },
      "nexus_dev",
    ),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled({ ...env, NODE_ENV: "staging" }, "nexus_dev"),
    false,
  )
  assert.equal(
    localShowcasePaymentEnabled(
      { NODE_ENV: "test", WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "true" },
      "",
    ),
    true,
  )
})
