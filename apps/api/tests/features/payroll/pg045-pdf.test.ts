import assert from "node:assert/strict"
import { test } from "node:test"
import { renderPayslipPdf } from "../../../src/features/payroll/payslip-pdf.js"

test("PG-045-T016 renders exact financial PDF operands, escaping and preference variants", () => {
  for (const preferences of [false, true]) {
    const raw = Buffer.from(
      renderPayslipPdf({
        employee: "Synthetic (QA)\\ caf\u00e9 \ud83d\ude00",
        employeeId: preferences ? "SYNTHETIC-EMPLOYEE" : undefined,
        showCompanyLogo: preferences,
        period: "Synthetic payroll",
        dates: "2071-01-01 to 2071-01-31",
        frequency: "Monthly",
        revision: 1,
        reference: "PG045-SYNTHETIC",
        generatedOn: "2071-02-01",
        earnings: [
          { name: "Base", amount: "1000.25" },
          { name: "Allowance", amount: "50.25" },
        ],
        deductions: [{ name: "Deduction", amount: "10.50" }],
        gross: "1050.50",
        totalDeductions: "10.50",
        net: "1040.00",
      }),
    )
    const pdf = raw.toString("latin1")
    assert.match(pdf, /^%PDF-1\.4\n/)
    const start = Number(pdf.match(/startxref\n(\d+)\n%%EOF\n$/)?.[1])
    assert.equal(pdf.slice(start, start + 5), "xref\n")
    const offsets = [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n /gm)]
    assert.ok(offsets.length > 4)
    offsets.forEach((entry, index) =>
      assert.ok(pdf.startsWith(`${index + 1} 0 obj\n`, Number(entry[1]))),
    )
    const streams = [...pdf.matchAll(/\/Length (\d+) >>\r?\nstream\r?\n/g)]
    assert.ok(streams.length)
    for (const match of streams) {
      const start = match.index + match[0].length
      const end = start + Number(match[1])
      assert.match(pdf.slice(end), /^\r?\n?endstream/)
    }
    const operands = [...pdf.matchAll(/\(([^()\r\n]*)\) Tj/g)].map((match) =>
      match[1].replace(/\\([0-7]{3})/g, (_, octal: string) =>
        String.fromCharCode(parseInt(octal, 8)),
      ),
    )
    assert.ok(
      operands.some((value) => value.includes("Synthetic (QA)\\ caf\u00e9 ?")),
    )
    for (const amount of ["1,000.25", "50.25", "1,050.50", "10.50", "1,040.00"])
      assert.ok(operands.includes(amount), amount)
    assert.match(pdf, /\/ActualText <FEFF20B1>/)
    assert.equal(pdf.includes("SYNTHETIC-EMPLOYEE"), preferences)
    assert.equal(pdf.includes("/Subtype /Image"), preferences)
    assert.doesNotMatch(pdf, /\/(?:JavaScript|Launch|OpenAction|URI)\b/)
  }
})
