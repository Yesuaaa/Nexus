import { expect, test } from "@playwright/test"

type Receipt = {
  method: string
  path: string
  status: number
  actor: string
  correlationId: string
}
type State = {
  changed: string[]
  target: {
    id: string
    status: string
    acceptedById: string
    acceptedDepartmentId: string
    workflow: { state: string }
    conversationId: string
  }
  events: { actorId: string; requestId: string }[]
  audit: { actorId: string; event: string; correlationId: string }[]
  notifications: { userId: string }[]
  ownerId: string
  signatures: Record<string, string[]>
  unrelatedRequestsEqual: boolean
  receipts: Receipt[]
}
test("PG-057-T018 genuine request inbox rewrite", async ({
  browser,
  request,
  baseURL,
}) => {
  const key = process.env.PG057_KEY ?? ""
  expect(/^[a-f0-9]{32}$/.test(key)).toBe(true)
  const get = async (path: string) => {
    const response = await request.get(
      `http://127.0.0.1:31865/__pg057/${path}`,
      { headers: { "x-pg057-key": key } },
    )
    expect(response.status()).toBe(200)
    return response.json()
  }
  const state = () => get("state") as Promise<State>
  for (const lane of ["headA", "headB", "admin"] as const) {
    await test.step(lane === "headA" ? "V090" : `V103-${lane}`, async () => {
      const seed = (await get(`session/${lane}`)) as {
        actor: string
        token: string
        targetId: string
        foreignId: string
        departmentId: string
      }
      const context = await browser.newContext({ baseURL })
      try {
        await context.addInitScript(
          (token) => sessionStorage.setItem("nexus.auth.token", token),
          seed.token,
        )
        const page = await context.newPage()
        const before = await state()
        if (lane === "admin") {
          await page.goto("/request-inbox")
          await expect(page).toHaveURL(/\/module$/)
        } else {
          const pending = page.waitForResponse(
            (r) => new URL(r.url()).pathname === "/api/request-inbox",
          )
          await page.goto("/request-inbox")
          const list = await pending
          expect(list.status()).toBe(200)
          const listCorrelation = await list.headerValue("x-correlation-id")
          const listed = (await list.json()) as {
            total: number
            serviceRequests: { id: string }[]
          }
          expect(listed.serviceRequests.map(({ id }) => id)).toEqual(
            lane === "headA" ? [seed.targetId] : [],
          )
          expect(listed.total).toBe(lane === "headA" ? 1 : 0)
          if (lane === "headA") {
            await page
              .getByRole("button", {
                name: `More actions for request ${seed.targetId}`,
                exact: true,
              })
              .click()
            const detail = page.waitForResponse(
              (r) =>
                new URL(r.url()).pathname ===
                `/api/request-inbox/${seed.targetId}`,
            )
            await page.getByRole("menuitem", { name: "Review request" }).click()
            const detailResponse = await detail
            expect(detailResponse.status()).toBe(200)
            const detailCorrelation =
              await detailResponse.headerValue("x-correlation-id")
            expect(
              (
                (await detailResponse.json()) as {
                  serviceRequest: { id: string }
                }
              ).serviceRequest.id,
            ).toBe(seed.targetId)
            const posted = page.waitForResponse(
              (r) =>
                new URL(r.url()).pathname ===
                `/api/request-inbox/${seed.targetId}/accept`,
            )
            await page
              .getByRole("button", { name: "Accept request", exact: true })
              .click()
            const accepted = await posted
            expect(accepted.status()).toBe(200)
            const correlationId = await accepted.headerValue("x-correlation-id")
            const after = await state()
            const receipt = after.receipts.find(
              (entry) => entry.correlationId === correlationId,
            )
            expect(receipt).toMatchObject({
              actor: seed.actor,
              status: 200,
              method: "POST",
              path: `/api/request-inbox/${seed.targetId}/accept`,
            })
            const listReceipt = after.receipts.find(
              (entry) => entry.correlationId === listCorrelation,
            )
            const detailReceipt = after.receipts.find(
              (entry) => entry.correlationId === detailCorrelation,
            )
            expect(listReceipt).toMatchObject({
              actor: seed.actor,
              method: "GET",
              path: "/api/request-inbox",
              status: 200,
            })
            expect(detailReceipt).toMatchObject({
              actor: seed.actor,
              method: "GET",
              path: `/api/request-inbox/${seed.targetId}`,
              status: 200,
            })
            expect(after.target).toMatchObject({
              id: seed.targetId,
              acceptedById: seed.actor,
              acceptedDepartmentId: seed.departmentId,
              status: "UNDER_REVIEW",
              workflow: { state: "CONSULTATION" },
            })
            expect(after.events).toEqual([
              { actorId: seed.actor, requestId: seed.targetId },
            ])
            expect(after.audit).toEqual([
              { actorId: seed.actor, event: "REQUEST_ACCEPTED", correlationId },
            ])
            expect(after.changed).toEqual([
              "RequestConversation",
              "RequestWorkflow",
              "ServiceOperationLog",
              "ServiceRequest",
              "WorkflowEvent",
              "WorkflowNotification",
            ])
            expect(after.notifications).toEqual([{ userId: after.ownerId }])
            expect(after.unrelatedRequestsEqual).toBe(true)
            for (const table of after.changed.filter(
              (name) => name !== "ServiceRequest",
            )) {
              expect(after.signatures[table].length).toBe(
                before.signatures[table].length + 1,
              )
              expect(
                before.signatures[table].every((signature) =>
                  after.signatures[table].includes(signature),
                ),
              ).toBe(true)
            }
            const chat = page.waitForResponse(
              (response) =>
                new URL(response.url()).pathname ===
                `/api/request-conversations/${seed.targetId}`,
            )
            await page
              .getByRole("dialog")
              .getByRole("button", { name: "Go to chat" })
              .click()
            await expect(page).toHaveURL(
              new RegExp(`/messages\\?request=${seed.targetId}$`),
            )
            const handoff = await chat
            expect(handoff.status()).toBe(200)
            const handoffCorrelation =
              await handoff.headerValue("x-correlation-id")
            const handoffReceipt = (await state()).receipts.find(
              (entry) => entry.correlationId === handoffCorrelation,
            )
            expect(handoffReceipt).toMatchObject({
              actor: seed.actor,
              method: "GET",
              path: `/api/request-conversations/${seed.targetId}`,
              status: 200,
            })
            await test.info().attach("V090-receipt", {
              body: JSON.stringify({
                receipt,
                listReceipt,
                detailReceipt,
                handoffReceipt,
                target: after.target,
                events: after.events,
                audit: after.audit,
                protectedTables: after.changed,
              }),
              contentType: "application/json",
            })
          }
        }
        if (lane !== "headA") {
          const outcome = await page.evaluate(async (id) => {
            const accessToken = sessionStorage.getItem("nexus.auth.token")
            const response = await fetch(`/api/request-inbox/${id}`, {
              headers: { authorization: `Bearer ${accessToken}` },
            })
            return {
              status: response.status,
              correlationId: response.headers.get("x-correlation-id"),
            }
          }, seed.targetId)
          expect(outcome.status).toBe(lane === "headB" ? 404 : 403)
          const after = await state()
          const receipt = after.receipts.find(
            (entry) => entry.correlationId === outcome.correlationId,
          )
          expect(receipt).toMatchObject({
            actor: seed.actor,
            status: outcome.status,
            method: "GET",
          })
          expect(after.target).toEqual(before.target)
          expect(after.audit).toEqual(before.audit)
          expect(
            JSON.stringify(after.signatures) ===
              JSON.stringify(before.signatures),
            "complete protected state retained",
          ).toBe(true)
          await test.info().attach(`V103-${lane}-receipt`, {
            body: JSON.stringify({
              outcome,
              receipt,
              protectedTargetEqual: true,
            }),
            contentType: "application/json",
          })
        }
      } finally {
        await context.close()
      }
    })
  }
})
