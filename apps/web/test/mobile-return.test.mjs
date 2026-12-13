import assert from "node:assert/strict"
import test from "node:test"
import { buildMobilePaymentReturn } from "../src/features/billing/lib/mobile-return.ts"

test("buildMobilePaymentReturn builds allowlisted app and web URLs for invoice returns", () => {
  assert.deepEqual(
    buildMobilePaymentReturn({
      kind: "invoice",
      invoice: "inv_12345",
    }),
    {
      kind: "invoice",
      invoiceId: "inv_12345",
      appUrl: "nexus://payment-return?kind=invoice&invoice=inv_12345",
      webUrl: "/billing-logs?invoice=inv_12345",
    },
  )
})

test("buildMobilePaymentReturn builds allowlisted app and web URLs for workflow returns", () => {
  assert.deepEqual(
    buildMobilePaymentReturn({
      kind: "workflow",
      request: "req_98765",
      result: "success",
    }),
    {
      kind: "workflow",
      requestId: "req_98765",
      result: "success",
      appUrl:
        "nexus://payment-return?kind=workflow&request=req_98765&result=success",
      webUrl: "/messages?scope=service&request=req_98765&xendit=success",
    },
  )

  assert.deepEqual(
    buildMobilePaymentReturn({
      kind: "workflow",
      request: "req_98765",
      result: "cancelled",
    }),
    {
      kind: "workflow",
      requestId: "req_98765",
      result: "cancelled",
      appUrl:
        "nexus://payment-return?kind=workflow&request=req_98765&result=cancelled",
      webUrl: "/messages?scope=service&request=req_98765&xendit=cancelled",
    },
  )
})

test("buildMobilePaymentReturn rejects untrusted kinds, invalid IDs, and unexpected results", () => {
  assert.equal(
    buildMobilePaymentReturn({
      kind: "javascript",
      invoice: "inv_12345",
    }),
    null,
  )
  assert.equal(
    buildMobilePaymentReturn({
      kind: "invoice",
      invoice: "inv_12345&redirect=https://evil.example",
    }),
    null,
  )
  assert.equal(
    buildMobilePaymentReturn({
      kind: "workflow",
      request: "req_98765",
      result: "paid",
    }),
    null,
  )
})
