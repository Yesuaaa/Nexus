import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "replaced or deleted showcase uploads are removed once nothing uses them",
  { timeout: 120_000 },
  async (t) => {
    const uploads: string[] = []
    const removed: string[] = []
    async function upload() {
      const path = `project-showcase/${randomUUID()}.webp`
      uploads.push(path)
      return path
    }
    const publicUrl = (path: string) =>
      `https://demo.supabase.co/storage/v1/object/public/${path}`
    const { prisma, base } = await startPgliteApp(t, {
      imageStorage: {
        upload,
        uploadWebp: upload,
        publicUrl,
        remove: async (path) => {
          removed.push(path)
        },
      },
    })
    const user = await prisma.user.create({
      data: {
        email: "cleanup@showcase.test",
        role: Role.SUPERADMIN,
        passwordHash: "unused",
      },
    })
    const headers = {
      Authorization: `Bearer ${(await issueSession(user)).token}`,
      "Content-Type": "application/json",
    }
    await prisma.service.create({
      data: { name: "Branding", description: "Test service" },
    })
    const management = base + "/project-showcase"
    const imageData =
      "data:image/webp;base64," + Buffer.from("RIFF0000WEBP").toString("base64")
    const input = (slug: string, image: string) => ({
      slug,
      name: "Cleanup " + slug,
      client: "Demo Studio",
      type: "Branding",
      year: 2026,
      description: "Image cleanup check.",
      image,
      position: 0,
      featured: false,
      fictional: true,
      published: false,
    })
    async function send(path: string, method: string, body: object) {
      const response = await fetch(management + path, {
        method,
        headers,
        body: JSON.stringify(body),
      })
      const text = await response.text()
      return {
        status: response.status,
        project: text
          ? (JSON.parse(text) as { project?: { id: string; image: string } })
              .project
          : undefined,
      }
    }

    const first = await send("", "POST", input("first", imageData))
    assert.equal(first.status, 201)
    const firstUrl = first.project!.image
    assert.equal(firstUrl, publicUrl(uploads[0]!))
    // Another entry reuses the uploaded URL, plus an external image.
    const external =
      "https://demo.supabase.co/storage/v1/object/public/projects/detail.webp"
    const second = await send("", "POST", input("second", firstUrl))
    assert.equal(second.status, 201)

    // Replacing the cover keeps the file while the second entry uses it.
    assert.equal(
      (
        await send("/" + first.project!.id, "PATCH", {
          ...input("first", imageData),
          version: 0,
        })
      ).status,
      200,
    )
    assert.deepEqual(removed, [])

    // Deleting the second entry releases the shared file.
    assert.equal(
      (await send(`/${second.project!.id}/archive`, "POST", { version: 0 }))
        .status,
      200,
    )
    assert.equal(
      (await send("/" + second.project!.id, "DELETE", { version: 1 })).status,
      204,
    )
    assert.deepEqual(removed, [uploads[0]])

    // A stale save rolls back only its own new upload.
    assert.equal(
      (
        await send("/" + first.project!.id, "PATCH", {
          ...input("first", imageData),
          version: 0,
        })
      ).status,
      409,
    )
    assert.deepEqual(removed, [uploads[0], uploads[2]])

    // Saving without changing the image keeps it.
    assert.equal(
      (
        await send("/" + first.project!.id, "PATCH", {
          ...input("first", publicUrl(uploads[1]!)),
          version: 1,
        })
      ).status,
      200,
    )
    assert.deepEqual(removed, [uploads[0], uploads[2]])

    // Replacing an upload with an external image removes the upload only.
    assert.equal(
      (
        await send("/" + first.project!.id, "PATCH", {
          ...input("first", external),
          version: 2,
        })
      ).status,
      200,
    )
    assert.deepEqual(removed, [uploads[0], uploads[2], uploads[1]])
    assert.equal(
      (
        await send("/" + first.project!.id, "PATCH", {
          ...input("first", "/landing/converyn-team-design.webp"),
          version: 3,
        })
      ).status,
      200,
    )
    assert.deepEqual(removed, [uploads[0], uploads[2], uploads[1]])
  },
)
