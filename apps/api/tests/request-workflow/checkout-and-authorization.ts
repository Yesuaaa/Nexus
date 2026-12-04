import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import type { WorkflowContext } from "./context.js"

/** Sandbox checkout, version checks, pauses and head handoffs. */
export async function checkoutAndAuthorization(
  t: TestContext,
  {
    prisma,
    department,
    client,
    accept,
    act,
    head,
    send,
    read,
    path,
    service,
    replacement,
    get,
    state,
  }: WorkflowContext,
) {
  await t.test(
    "version checks, pause and department head handoffs enforce live authorization",
    async () => {
      const heldRequest = await prisma!.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: "Paused request",
        },
      })
      assert.equal((await accept(heldRequest.id)).status, 200)
      const initial = await read(head, heldRequest.id)
      const concurrent = await Promise.all([
        send(
          head,
          { type: "INTERNAL_NOTE", note: "Version race one" },
          initial.version,
          randomUUID(),
          heldRequest.id,
        ),
        send(
          head,
          { type: "INTERNAL_NOTE", note: "Version race two" },
          initial.version,
          randomUUID(),
          heldRequest.id,
        ),
      ])
      assert.deepEqual(
        concurrent.map((response) => response.status).sort(),
        [200, 409],
      )
      const before = await read(head, heldRequest.id)
      const held = await act(
        head,
        { type: "HOLD", note: "Awaiting client availability" },
        heldRequest.id,
      )
      assert.equal(held.state, "ON_HOLD")
      assert.equal(
        (
          await send(
            head,
            {
              type: "REQUEST_REQUIREMENT",
              title: "Extra",
              details: "Please supply the requested documents.",
              mandatory: true,
            },
            before.version,
            randomUUID(),
            heldRequest.id,
          )
        ).status,
        409,
      )
      const resumed = await act(
        head,
        { type: "RESUME", note: "Client available" },
        heldRequest.id,
      )
      assert.equal(resumed.state, "CONSULTATION")
      await prisma!.department.update({
        where: { id: department.id },
        data: { headId: replacement.id },
      })
      assert.equal((await get(head)).status, 404)
      assert.equal(
        (
          await fetch(`${path()}/files/${state.submittedFileId}`, {
            headers: head.headers,
          })
        ).status,
        404,
      )
      assert.equal((await get(replacement)).status, 200)
      const replacementView = await read(replacement)
      assert.ok(replacementView.internal)
      assert.equal((await get()).status, 200)
      await prisma!.department.update({
        where: { id: department.id },
        data: { headId: head.id },
      })
    },
  )
}
