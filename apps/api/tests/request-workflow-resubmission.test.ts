import assert from "node:assert/strict"
import { test } from "node:test"
import { createWorkflowContext } from "./request-workflow/context.js"

test(
  "a rejected requirement response can be corrected and replaced, even with five files",
  { timeout: 120_000 },
  async (t) => {
    const { accept, act, send, read, upload, client, head, prisma } =
      await createWorkflowContext(t)
    assert.equal((await accept()).status, 200)
    const requested = await act(head, {
      type: "REQUEST_REQUIREMENT",
      title: "Brand assets",
      details: "Upload your brand assets.",
      mandatory: true,
    })
    const requirementId = requested.requirements[0]!.id
    const submit = (fileIds: string[], submission = "Brand assets") => ({
      type: "SUBMIT_REQUIREMENT",
      requirementId,
      submission,
      fileIds,
    })
    const fileIds = async () =>
      new Set((await read(head)).requirements[0]!.fileIds)

    const original: string[] = []
    for (let index = 0; index < 5; index++)
      original.push((await upload(client, `asset-${index}.txt`)).id)
    const submitted = await act(client, submit(original))
    assert.equal(submitted.requirements[0]!.status, "SUBMITTED")
    assert.deepEqual(
      new Set(submitted.requirements[0]!.fileIds),
      new Set(original),
    )

    // A response awaiting review cannot be replaced.
    const pending = await read()
    assert.equal(
      (await send(client, submit([original[0]!]), pending.version)).status,
      409,
    )
    assert.deepEqual(await fileIds(), new Set(original))

    // Replace one wrong file in a rejected five-file response.
    await act(head, {
      type: "REVIEW_REQUIREMENT",
      requirementId,
      approve: false,
      note: "asset-4.txt is the wrong file",
    })
    const corrected = await upload(client, "asset-4-corrected.txt")
    const kept = [...original.slice(0, 4), corrected.id]
    const resubmitted = await act(client, submit(kept, "Corrected asset"))
    assert.equal(resubmitted.requirements[0]!.status, "SUBMITTED")
    assert.deepEqual(
      new Set(resubmitted.requirements[0]!.fileIds),
      new Set(kept),
    )

    // Rejected files no longer count toward the five-file limit.
    await act(head, {
      type: "REVIEW_REQUIREMENT",
      requirementId,
      approve: false,
      note: "Send a new set",
    })
    const replacements: string[] = []
    for (let index = 0; index < 5; index++)
      replacements.push((await upload(client, `replacement-${index}.txt`)).id)
    const replaced = await act(client, submit(replacements, "New set"))
    assert.deepEqual(
      new Set(replaced.requirements[0]!.fileIds),
      new Set(replacements),
    )
    assert.equal(replaced.requirements[0]!.submission, "New set")
    // Files dropped from the response stay in the request's file history.
    assert.equal(
      await prisma.workflowFile.count({
        where: { id: { in: [...original, corrected.id] } },
      }),
      6,
    )

    // An accepted response keeps its files and cannot be replaced.
    const approved = await act(head, {
      type: "REVIEW_REQUIREMENT",
      requirementId,
      approve: true,
      note: "",
    })
    assert.equal(approved.requirements[0]!.status, "COMPLETED")
    assert.equal(
      (await send(client, submit([original[0]!]), approved.version)).status,
      409,
    )
    assert.deepEqual(await fileIds(), new Set(replacements))
  },
)
