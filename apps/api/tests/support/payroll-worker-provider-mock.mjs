if (process.env.NODE_ENV !== "test" || !process.send)
  throw new Error("Worker mock requires test IPC")

const { getPrisma } = await import("../../src/lib/db.js")
const prisma = getPrisma()
const query = prisma.$queryRaw.bind(prisma)
prisma.$queryRaw = async (...args) => {
  const result = await query(...args)
  if (args[0].join?.("").includes('ORDER BY "nextDispatchAt"'))
    process.send({ polled: true })
  return result
}
const transaction = prisma.$transaction.bind(prisma)
prisma.$transaction = async (...args) => {
  try {
    const result = await transaction(...args)
    if (
      result?.webhookClaim &&
      process.env.PAYROLL_TEST_PAUSE_WEBHOOK === "1"
    ) {
      const held = new Promise((resolve) => process.once("message", resolve))
      process.send({ webhookClaimed: true })
      await held
    }
    if (result?.request && process.env.PAYROLL_TEST_PAUSE_AFTER_CLAIM === "1") {
      process.send({ claimed: true })
      await new Promise(() => {})
    }
    return result
  } catch (error) {
    if (error.message === "Payout processing claim expired")
      process.send({ fenced: true })
    throw error
  }
}

globalThis.fetch = async (url, init) => {
  if (
    String(url) !== "https://api.xendit.co/v3/payouts" ||
    init?.method !== "POST"
  )
    throw new Error("Unexpected network request from payroll worker")
  const request = JSON.parse(init.body)
  const key = new Headers(init.headers).get("idempotency-key")
  const answer = new Promise((resolve) => process.once("message", resolve))
  process.send({ key, body: init.body })
  const { status, payoutId } = await answer
  return Response.json({
    payout_id: payoutId,
    reference_id: request.reference_id,
    destination_currency: "PHP",
    destination_amount: request.payout_details.source_amount,
    status,
    ...(status === "FAILED" && { failure_code: "TEMPORARY_TRANSFER_ERROR" }),
    updated: new Date().toISOString(),
  })
}
