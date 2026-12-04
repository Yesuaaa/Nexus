import { inflateRawSync } from "node:zlib"
import { payrollReportWorkbook } from "../../../src/features/payroll/payroll-report-workbook.js"
import assert from "node:assert/strict"
import { test } from "node:test"
import { payrollReportCsv } from "../../../src/features/payroll/payroll-reports.service.js"

test("payroll CSV escapes quoted fields and prevents spreadsheet formulas", () => {
  const csv = payrollReportCsv(
    ["Name", "Amount"],
    [
      {
        id: "row",
        targetId: "run",
        status: "",
        cells: ['  =HYPERLINK("x")', "12300.01"],
      },
      {
        id: "row2",
        targetId: "run",
        status: "",
        cells: ['Dela Cruz, "J."', "0.00"],
      },
    ],
  )
  assert.equal(
    csv,
    '\uFEFF"Name","Amount"\r\n"\'  =HYPERLINK(""x"")","12300.01"\r\n"Dela Cruz, ""J.""","0.00"\r\n',
  )
  // PG-038-F004-A019-T019
  const values = [
    "=1+1",
    " +1",
    "\uFEFF-2",
    "@sample",
    "\tplain",
    "Line\r\nnext",
    'a"b,c',
    "-0.10",
  ]
  const records = values.map((value, index) => ({
    id: String(index),
    targetId: "synthetic-run",
    status: "",
    cells: [value],
  }))
  assert.equal(
    payrollReportCsv(["Cell"], records),
    '\uFEFF"Cell"\r\n"\'=1+1"\r\n"\' +1"\r\n"\'\uFEFF-2"\r\n"\'@sample"\r\n"\'\tplain"\r\n"Line\r\nnext"\r\n"a""b,c"\r\n"\'-0.10"\r\n',
  )
})

test("Excel export uses typed money and literal text with styled, frozen and filterable columns", () => {
  const workbook = payrollReportWorkbook(
    [
      {
        name: "Employee Payroll Details",
        columns: ["Employee", "Net pay"],
        currency: new Set([1]),
        rows: [
          {
            id: "row",
            targetId: "run",
            status: "",
            cells: ["=HYPERLINK(&x)", "12300.01"],
          },
        ],
      },
    ],
    ["Scope: November 2026"],
  )
  const files = new Map<string, string>()
  for (let offset = 0; workbook.readUInt32LE(offset) === 0x04034b50;) {
    const size = workbook.readUInt32LE(offset + 18)
    const nameLength = workbook.readUInt16LE(offset + 26)
    const start = offset + 30 + nameLength
    const path = workbook.toString("utf8", offset + 30, start)
    files.set(
      path,
      inflateRawSync(workbook.subarray(start, start + size)).toString("utf8"),
    )
    offset = start + size
  }
  const sheet = files.get("xl/worksheets/sheet1.xml")!
  assert.match(sheet, /state="frozen"/)
  assert.match(sheet, /autoFilter ref="A3:B4"/)
  assert.match(sheet, /t="n"><v>12300\.01<\/v>/)
  assert.match(
    sheet,
    /t="inlineStr"><is><t xml:space="preserve">=HYPERLINK\(&amp;x\)/,
  )
  assert.doesNotMatch(sheet, /<f>/)
  assert.match(files.get("xl/styles.xml")!, /FF2F5BFF/)
  assert.match(files.get("xl/styles.xml")!, /₱/)
  // PG-038-F004-A020-T020
  const make = (label: string, amount: string, count = "2") =>
    payrollReportWorkbook(
      [
        {
          name: "Synthetic",
          columns: ["Label", "Amount", "Count", "Blank"],
          currency: new Set([1]),
          numeric: new Set([2, 3]),
          rows: [
            {
              id: "synthetic",
              targetId: "run",
              status: "",
              cells: [label, amount, count, ""],
            },
          ],
        },
      ],
      [],
    )
  const archive = make("<literal>\u0001", "1234567890123.45")
  const entries = new Map<string, string>()
  for (let offset = 0; archive.readUInt32LE(offset) === 0x04034b50;) {
    const size = archive.readUInt32LE(offset + 18)
    const nameEnd = offset + 30 + archive.readUInt16LE(offset + 26)
    const start = nameEnd + archive.readUInt16LE(offset + 28)
    entries.set(
      archive.toString("utf8", offset + 30, nameEnd),
      inflateRawSync(archive.subarray(start, start + size)).toString("utf8"),
    )
    offset = start + size
  }
  const verified = entries.get("xl/worksheets/sheet1.xml")!
  assert.match(
    entries.get("xl/_rels/workbook.xml.rels")!,
    /Target="worksheets\/sheet1.xml"/,
  )
  assert.match(verified, /&lt;literal&gt;<\/t>/)
  assert.equal(verified.includes("\u0001"), false)
  assert.doesNotMatch(verified, /<f(?:>|\s)|externalLink|hyperlink/)
  assert.match(verified, /t="n"><v>1234567890123\.45<\/v>/)
  assert.match(verified, /t="n"><v>2<\/v>/)
  assert.match(verified, /r="D3"[^>]*t="inlineStr"/)
  assert.doesNotThrow(() => make("a".repeat(32767), "0.00"))
  assert.throws(
    () => make("a".repeat(32768), "0.00"),
    /A report field exceeds Excel cell limits/,
  )
  assert.throws(
    () => make("Synthetic", "12345678901234.56"),
    /A report value exceeds Excel's exact numeric precision/,
  )
})
