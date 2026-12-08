import assert from "node:assert/strict"
import { test } from "node:test"
import {
  parseInquiryService,
  withInquiryService,
} from "../src/features/public-services/model/service-inquiry-link.ts"
import { formatServicePrice } from "../src/features/services/model/service-pricing.ts"

test("PG-060 T001 preserves only valid inquiry service context", () => {
  for (const [variant, value, expected] of [
    ["V001", "a", "a"],
    ["V002", "a".repeat(80), "a".repeat(80)],
    ["V003", "a".repeat(81), undefined],
    ["V004", "", undefined],
    ["V005", ["a", "b"], undefined],
    ["V006", "a/b", undefined],
    ["V007", "a%2Fb", undefined],
  ]) {
    const parsed = parseInquiryService(value)
    assert.equal(parsed, expected, variant)
    for (const pathname of ["/login", "/register"]) {
      const url = new URL(
        withInquiryService(pathname, parsed),
        "http://localhost",
      )
      assert.equal(url.pathname, pathname, variant)
      assert.deepEqual(
        [...url.searchParams],
        expected === undefined ? [] : [["service", expected]],
        variant,
      )
    }
  }
})

test("PG-060 T003 shows only eligible prices with the approved labels", () => {
  const pricing = {
    pricingModel: "FIXED",
    currency: "PHP",
    amount: "1250.50",
    billingInterval: null,
    isPublic: true,
  }
  const hidden = {
    label: "Custom quotation",
    amount: "Contact for pricing",
    suffix: "",
  }
  for (const [variant, input, expected] of [
    [
      "V015",
      pricing,
      { label: "Package price", amount: "₱1,250.50", suffix: "one-time" },
    ],
    [
      "V016",
      { ...pricing, pricingModel: "RECURRING", billingInterval: "MONTHLY" },
      { label: "Package price", amount: "₱1,250.50", suffix: "/ month" },
    ],
    ["V017", { ...pricing, isPublic: false }, hidden],
    ["V018", { ...pricing, pricingModel: "CUSTOM_QUOTE" }, hidden],
    ["V019", { ...pricing, amount: null }, hidden],
  ]) {
    assert.deepEqual(formatServicePrice(input), expected, variant)
  }
})
