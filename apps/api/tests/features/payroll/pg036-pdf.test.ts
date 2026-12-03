import assert from "node:assert/strict"
import { test } from "node:test"
import { renderPayslipPdf } from "../../../src/features/payroll/payslip-pdf.js"

for (const long of [false, true]) {
  test(
    "PG-036-F003-A003-T011 validates PDF structure and " +
      (long ? "continuation" : "minimal") +
      " content",
    () => {
      const labels = Array.from({ length: 96 }, (_, index) => ({
        name: "Synthetic line " + index,
        amount: "0.10",
      }))
      const buffer = Buffer.from(
        renderPayslipPdf({
          employee: "Synthetic (QA)\\ 😀",
          ...(long ? { employeeId: "PG036-EXPLICIT-ID" } : {}),
          showCompanyLogo: long,
          period: "Synthetic period",
          dates: "2071-01-01 to 2071-01-31",
          frequency: "Monthly",
          revision: 2,
          reference: "PG036-PDF",
          generatedOn: "2071-02-01",
          earnings: long ? labels : [{ name: "Base (one)\\", amount: "0.20" }],
          deductions: [],
          gross: long ? "9.60" : "0.20",
          totalDeductions: "0.00",
          net: long ? "9.60" : "0.20",
        }),
      )
      const text = buffer.toString("latin1")
      assert.match(text, /^%PDF-1\.4\n/)
      const start = Number(text.match(/startxref\n(\d+)\n%%EOF\n$/)?.[1])
      assert.equal(text.slice(start, start + 5), "xref\n")
      const entries = [...text.slice(start).matchAll(/^(\d{10}) 00000 n /gm)]
      for (const [index, entry] of entries.entries()) {
        const offset = Number(entry[1])
        assert.equal(
          text.slice(offset, offset + String(index + 1).length + 7),
          index + 1 + " 0 obj\n",
        )
      }
      const streamObjects = [
        ...text.matchAll(/\/Length (\d+) >>\r?\nstream\r?\n/g),
      ]
      assert.ok(streamObjects.length > 0)
      for (const stream of streamObjects) {
        const start = stream.index + stream[0].length
        const length = Number(stream[1])
        const end = start + length
        const marker = text.indexOf("endstream", start)
        assert.equal(
          buffer.subarray(end, marker).toString("ascii").replace(/\r?\n/, ""),
          "",
        )
        assert.ok(
          end === marker ? /[\r\n]/.test(text[end - 1] ?? "") : end < marker,
        )
      }
      const pages = [
        ...text.matchAll(
          /\/Type \/Page \/Parent 2 0 R \/MediaBox \[0 0 595\.28 841\.89\]/g,
        ),
      ]
      assert.ok(long ? pages.length > 1 : pages.length === 1)
      assert.ok(text.includes("/Count " + pages.length + " /Kids ["))
      assert.ok(text.includes("Synthetic \\050QA\\051\\134 ?"))
      assert.ok(text.includes(long ? "9.60" : "0.20"))
      assert.ok(text.includes("0.00"))
      assert.equal(text.includes("PG036-EXPLICIT-ID"), long)
      assert.equal(text.includes("/Subtype /Image"), long)
      assert.doesNotMatch(text, /\/(?:JavaScript|Launch|OpenAction|URI)\b/)
      if (long) {
        assert.match(text, /continued/i)
        for (const label of labels)
          assert.ok(text.includes("(" + label.name + ")"))
      } else {
        assert.ok(text.includes("Base \\050one\\051\\134"))
        assert.match(text, /No deductions/i)
      }
    },
  )
}
