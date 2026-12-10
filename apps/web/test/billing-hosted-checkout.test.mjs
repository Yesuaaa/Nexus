import assert from "node:assert/strict"
import { test } from "node:test"
import {
  hostedCheckoutMessage,
  hostedCheckoutState,
} from "../src/features/billing/model/hosted-checkout.ts"
import { money } from "../src/features/billing/model/format.ts"

const attempt = (status, amount = "120.00", isTest = false) => ({
  reference: `INVOICE-${status}-${amount}`,
  amount,
  status,
  exception: null,
  hosted: true,
  isTest,
})

test("a held card payment keeps the invoice under review even behind a newer checkout", () => {
  // Newest first, as the API returns them.
  const state = hostedCheckoutState(
    [attempt("EXPIRED", "100.00"), attempt("EXCEPTION")],
    false,
  )
  assert.equal(state.latest?.status, "EXPIRED")
  assert.equal(state.underReview, true)
  assert.equal(state.refundedAmount, null)
  // Sandbox attempts are not hosted card captures.
  assert.equal(
    hostedCheckoutState([{ ...attempt("EXCEPTION"), hosted: false }], false)
      .underReview,
    false,
  )
})

test("invoice amounts have separators and a leading minus for refunds", () => {
  assert.equal(money("125000.00"), "₱125,000.00")
  assert.equal(money("-500.00"), "-₱500.00")
  assert.equal(money("0.00"), "₱0.00")
})

test("a fully refunded card payment is reported as refunded, not expired", () => {
  const refunded = hostedCheckoutState([attempt("REFUNDED")], false)
  assert.equal(refunded.underReview, false)
  assert.equal(refunded.refundedAmount, "120.00")
  assert.equal(
    hostedCheckoutMessage("refunded", false),
    "Your card payment was refunded.",
  )
  assert.equal(
    hostedCheckoutMessage("review", false),
    "Your payment is under review.",
  )
  // A newer checkout after the refund replaces the notice.
  assert.equal(
    hostedCheckoutState([attempt("PENDING"), attempt("REFUNDED")], false)
      .refundedAmount,
    null,
  )
  assert.equal(
    hostedCheckoutMessage("verified", true),
    "Xendit confirmed your test payment.",
  )
  assert.equal(hostedCheckoutMessage("toString", false), "")
})
