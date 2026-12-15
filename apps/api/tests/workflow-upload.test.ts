import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { parseWorkflowUpload } from "../src/features/request-workflow/workflow.files.js"

const megabyte = 1024 * 1024
const pdf = (size: number) => {
  const data = Buffer.alloc(size, 120)
  data.write("%PDF-")
  return data
}
const upload = (content: string) =>
  parseWorkflowUpload({
    uploadId: randomUUID(),
    name: "plan.pdf",
    mimeType: "application/pdf",
    content,
  })

test("files up to exactly 5 MB are accepted whole", () => {
  for (const size of [5, 6, 7, 4 * megabyte, 5 * megabyte]) {
    const data = pdf(size)
    const saved = upload(data.toString("base64"))
    assert.equal(saved.size, size)
    assert.ok(saved.data.equals(data))
  }
  assert.throws(() => upload(pdf(5 * megabyte + 1).toString("base64")), {
    status: 400,
  })
})

test("text that isn't base64 is refused", () => {
  const valid = pdf(6).toString("base64")
  for (const content of [
    "",
    valid.slice(0, -1),
    valid + "=",
    valid + "====",
    "=" + valid.slice(1),
    valid.slice(0, 4) + "====",
    valid.slice(0, 2) + "==" + valid.slice(4),
    valid.slice(0, 3) + "-" + valid.slice(4),
    valid + "\n",
  ])
    assert.throws(
      () => upload(content),
      { status: 400 },
      JSON.stringify(content),
    )
})
