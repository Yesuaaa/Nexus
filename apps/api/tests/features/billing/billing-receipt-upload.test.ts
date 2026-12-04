import assert from "node:assert/strict"
import { test } from "node:test"
import { PDFDocument } from "pdf-lib"
import { validateReceiptPdf } from "../../../src/features/billing/billing-receipt-pdf.js"
import { parseWorkflowUpload } from "../../../src/features/request-workflow/workflow.files.js"
import { serializePdf } from "../../../src/shared/pdf.js"

const limit = 5 * 1024 * 1024
const receipt = {
  uploadId: "9c864c6c-d164-4964-907d-761218d06096",
  name: "receipt.pdf",
  mimeType: "application/pdf",
}

function pdfBytes(size: number) {
  const data = Buffer.alloc(size, 0x20)
  data.write("%PDF-1.4\n")
  return data
}

test("shared attachment parser preserves PDF bytes through the inclusive receipt limit", () => {
  for (const size of [32, 1024 * 1024, 4 * 1024 * 1024, limit]) {
    const data = pdfBytes(size)
    const parsed = parseWorkflowUpload({
      ...receipt,
      content: data.toString("base64"),
    })
    assert.equal(parsed.size, size)
    assert.ok(parsed.data.equals(data), `PDF bytes changed at ${size} bytes`)
  }
})

test("one byte above the receipt limit is rejected after decoding", () => {
  const content = pdfBytes(limit + 1).toString("base64")
  assert.equal(content.length, pdfBytes(limit).toString("base64").length)
  assert.throws(() => parseWorkflowUpload({ ...receipt, content }), {
    status: 400,
    message: "Files must be between 1 byte and 5 MB",
  })
})

test("shared attachment parser rejects malformed Base64 before decoding", () => {
  for (const suffix of ["A", "A=AA", "A===", "AAAA\n", "A_AA", "A AA"]) {
    assert.throws(
      () => parseWorkflowUpload({ ...receipt, content: "JVBERi0x" + suffix }),
      { status: 400, message: "Invalid or oversized file content" },
    )
  }
})

test("expense PDFs support classic cross-references and compressed cross-reference streams", async () => {
  await validateReceiptPdf(Buffer.from(serializePdf(["q\nQ\n"])))
  const document = await PDFDocument.create()
  document.addPage()
  document.addPage()
  document.setTitle("Receipt archive")
  await validateReceiptPdf(
    Buffer.from(await document.save({ useObjectStreams: true })),
  )
})

test("expense PDFs accept an empty final cross-reference table with an earlier populated table", async () => {
  const original = Buffer.from(serializePdf(["q\nQ\n"])).toString("latin1")
  const previous = /startxref\n(\d+)/.exec(original)?.[1]
  assert.ok(previous)
  const updated =
    original +
    `xref\n0 0\ntrailer\n<< /Size 6 /Root 1 0 R /Prev ${previous} >>\nstartxref\n${original.length}\n%%EOF\n`
  await validateReceiptPdf(Buffer.from(updated, "latin1"))
})

test("expense PDFs reject incomplete structure and incorrect cross-reference offsets", async () => {
  const valid = Buffer.from(serializePdf(["q\nQ\n"])).toString("latin1")
  const malformed = [
    "%PDF-1.4\nOnly a header",
    valid.slice(0, -18),
    valid.replace("trailer", "invalid"),
    valid.replace(/startxref\n\d+/, "startxref\n99999"),
    valid.replace(/\d{10} 00000 n/, "0000000001 00000 n"),
    Buffer.from(serializePdf([])).toString("latin1"),
  ]
  for (const input of malformed)
    await assert.rejects(validateReceiptPdf(Buffer.from(input, "latin1")), {
      status: 400,
      message: "Invalid PDF structure",
    })
})
