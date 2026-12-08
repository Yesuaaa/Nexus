import assert from "node:assert/strict"
import { test } from "node:test"
import { createWorkflowContext } from "./request-workflow/context.js"
import { checkoutReturnTarget } from "../src/features/request-workflow/checkout-return.js"

test("mobile checkout returns navigate without settling payments and reject arbitrary targets", async (t) => {
  const { origin, request, prisma } = await createWorkflowContext(t)
  assert.equal(checkoutReturnTarget(undefined), "web")
  for (const value of [null, "https://evil.test", ["mobile"], {}, 1])
    assert.throws(() => checkoutReturnTarget(value))
  const path = `${origin}/api/webhooks/xendit/return/${request.id}/success`
  const before = await prisma.workflowPayment.findUnique({
    where: { requestId: request.id },
  })
  const web = await fetch(path, { redirect: "manual" })
  assert.equal(web.status, 303)
  assert.match(web.headers.get("location") ?? "", /\/messages\?/)
  const mobile = await fetch(`${path}?returnTarget=mobile`)
  assert.equal(mobile.status, 200)
  assert.equal(mobile.headers.get("cache-control"), "no-store")
  assert.match(
    mobile.headers.get("content-security-policy") ?? "",
    /script-src 'nonce-/,
  )
  const html = await mobile.text()
  assert.ok(html.includes(`nexus://requests/${request.id}?checkout=return`))
  assert.ok(html.includes("Open Converyn"))
  assert.ok(html.includes("Continue on the web"))
  assert.deepEqual(
    await prisma.workflowPayment.findUnique({
      where: { requestId: request.id },
    }),
    before,
  )
  const invalid = await fetch(`${path}?returnTarget=https://evil.test`, {
    redirect: "manual",
  })
  assert.equal(invalid.status, 400)
  const invoice = await fetch(
    `${origin}/api/webhooks/xendit/invoice-return/${request.id}?returnTarget=mobile`,
  )
  assert.equal(invoice.status, 200)
  assert.ok(
    (await invoice.text()).includes(
      `nexus://billing-logs?invoice=${request.id}`,
    ),
  )
})
