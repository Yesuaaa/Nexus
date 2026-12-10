import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import sharp from "sharp"
import { crc32 } from "node:zlib"
import {
  hashPassword,
  verifyPassword,
} from "../src/features/auth/auth.password.js"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { PrismaClient, Role } from "../src/generated/prisma/client.js"
import { ServiceImageStorageError } from "../src/features/services/service-image-storage.js"
import { startPgliteApp } from "./support/pglite-app.js"
import {
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./support/pg036-payroll-documents.js"

type ProfileBody = Awaited<
  ReturnType<
    typeof import("../src/features/auth/profile.service.js").getProfile
  >
>
const profileBody = async (response: Response) =>
  (await response.json()) as ProfileBody

const oldPassword = "Synthetic-current-046!"
const newPassword = "Synthetic-replaced-046!"
const name = "Zo\u00eb O'Neil"
const contact = "+09123456789"

async function setup(t: TestContext, testLimiter = false) {
  requirePg036Embedded()
  const uploads: string[] = []
  const removed: string[] = []
  let outage = false
  let removeFault = false
  const staged = new Set<string>()
  const save = (directory: string, ext: string) => {
    if (outage) throw new ServiceImageStorageError("Synthetic failure")
    const path = directory + "/pg046-" + (uploads.length + 1) + "." + ext
    uploads.push(path)
    staged.add(path)
    return Promise.resolve(path)
  }
  if (testLimiter) {
    const original = process.env.TRUST_PROXY
    process.env.TRUST_PROXY = "127.0.0.1"
    t.after(() => {
      if (original === undefined) delete process.env.TRUST_PROXY
      else process.env.TRUST_PROXY = original
    })
  }
  const { base, prisma, db } = await startPgliteApp(t, {
    imageStorage: {
      upload: (_body, dir = "services") => save(dir, "png"),
      uploadWebp: (_body, dir = "services") => save(dir, "webp"),
      remove: async (path) => {
        removed.push(path)
        if (removeFault) throw new Error("Synthetic removal unavailable")
        staged.delete(path)
      },
      publicUrl: (path) => "https://media.pg046.test/" + path,
    },
  })
  await verifyPg036Embedded(prisma)
  const hash = await hashPassword(oldPassword)
  async function account(id: string, role: Role = "STAFF", linked = false) {
    const user = await prisma.user.create({
      data: {
        id: "pg046-" + id,
        email: id + "@pg046.test",
        role,
        fullName: "Synthetic " + id,
        passwordHash: hash,
      },
    })
    const employee = linked
      ? await prisma.employee.create({
          data: {
            userId: user.id,
            fullName: user.fullName!,
            employeeId: "PG046-" + id,
          },
        })
      : null
    return { ...(await issueSession(user)), user, employee }
  }
  const owner = await account("owner", "STAFF", true)
  const foreign = await account("foreign", "STAFF", true)
  const call = (
    path: string,
    token: string | null,
    method = "GET",
    body?: unknown,
    syntheticSource?: string,
  ) =>
    fetch(base + "/auth" + path, {
      method,
      headers: {
        ...(syntheticSource ? { "X-Forwarded-For": syntheticSource } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  return {
    prisma,
    db,
    owner,
    foreign,
    account,
    call,
    uploads,
    removed,
    staged,
    setRemoveFault: () => {
      removeFault = true
    },
    setOutage: () => {
      outage = true
    },
  }
}

const personal = {
  fullName: "  " + name + "  ",
  contactNumber: " " + contact + " ",
}
const specialist = (updatedAt: Date) => ({
  bio: " Synthetic bio ",
  imageUrl: "",
  specialties: [" First ", "Second", "First"],
  socialLinks: [
    { platform: " Z ", url: "https://pg046.test/a b" },
    { platform: "A", url: "https://pg046.test/b" },
  ],
  projects: [
    {
      title: "Z",
      summary: "Synthetic summary",
      contribution: "",
      thumbnailUrl: "",
      projectUrl: "",
      isPublished: false,
    },
    {
      title: "A",
      summary: "Synthetic summary",
      contribution: "Scope",
      thumbnailUrl: "",
      projectUrl: "https://pg046.test/",
      isPublished: true,
    },
  ],
  updatedAt: updatedAt.toISOString(),
})
const state = (prisma: PrismaClient) =>
  Promise.all([
    prisma.user.findMany({ orderBy: { id: "asc" } }),
    prisma.employee.findMany({ orderBy: { id: "asc" } }),
    prisma.specialistSocialLink.findMany({ orderBy: { id: "asc" } }),
    prisma.specialistPortfolioProject.findMany({ orderBy: { id: "asc" } }),
    prisma.department.findMany({ orderBy: { id: "asc" } }),
    prisma.team.findMany({ orderBy: { id: "asc" } }),
  ])
const image = async () =>
  "data:image/png;base64," +
  (
    await sharp({
      create: { width: 16, height: 16, channels: 3, background: "#54768c" },
    })
      .png()
      .toBuffer()
  ).toString("base64")

test("PG-046-T014 independently enforces current sessions and role/linkage", async (t) => {
  const { prisma, owner, account, call, uploads } = await setup(t, true)
  const revoked = await account("revoked")
  const expired = await account("expired")
  const disabled = await account("disabled")
  const archived = await account("archived")
  const unlinked = await account("unlinked")
  await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  await prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  await prisma.user.update({
    where: { id: disabled.user.id },
    data: { isActive: false },
  })
  await prisma.user.update({
    where: { id: archived.user.id },
    data: { accountDeletedAt: new Date() },
  })
  const payload = specialist(owner.employee!.updatedAt)
  const dataUrl = await image()
  const before = await state(prisma)
  for (const token of [
    null,
    "invalid",
    revoked.token,
    expired.token,
    disabled.token,
    archived.token,
  ]) {
    for (const [path, method, body] of [
      ["/profile", "GET", undefined],
      ["/profile", "PATCH", personal],
      ["/profile/specialist", "PUT", payload],
      ["/profile/images", "POST", { kind: "avatar", dataUrl }],
      [
        "/change-password",
        "POST",
        { currentPassword: oldPassword, newPassword },
      ],
    ] as const)
      assert.equal(
        (await call(path, token, method, body)).status,
        401,
        path + " " + method,
      )
  }
  assert.deepEqual(await state(prisma), before)
  for (const role of ["USER", "ADMIN", "SUPERADMIN"] as const) {
    const actor = await account(role.toLowerCase(), role, true)
    assert.equal(
      (await call("/profile/specialist", actor.token, "PUT", payload)).status,
      403,
    )
    assert.equal(
      (
        await call("/profile/images", actor.token, "POST", {
          kind: "project",
          dataUrl,
        })
      ).status,
      403,
    )
  }
  assert.equal(
    (await call("/profile/specialist", unlinked.token, "PUT", payload)).status,
    409,
  )
  assert.equal(
    (
      await call("/profile/images", unlinked.token, "POST", {
        kind: "project",
        dataUrl,
      })
    ).status,
    403,
  )
  for (const [path, method, limit, source] of [
    ["/profile", "PATCH", 30, "192.0.2.46"],
    ["/profile/specialist", "PUT", 30, "192.0.2.47"],
    ["/profile/images", "POST", 20, "192.0.2.48"],
  ] as const) {
    for (let index = 0; index < limit; index++)
      assert.equal(
        (await call(path, owner.token, method, {}, source)).status,
        400,
      )
    const denied = await call(path, owner.token, method, {}, source)
    assert.equal(denied.status, 429)
    assert.deepEqual(await denied.json(), {
      error: "Too many requests. Try again later",
    })
    const retry = Number(denied.headers.get("Retry-After"))
    assert.ok(retry > 0 && retry <= 60)
  }
  assert.deepEqual(uploads, [])
})

test("PG-046-T015 scopes profile DTO and ignores forged relations", async (t) => {
  const { prisma, owner, foreign, account, call } = await setup(t)
  const head = await prisma.department.create({
    data: { name: "Synthetic department", headId: owner.user.id },
  })
  const admin = await account("admin", "ADMIN", true)
  const adminHead = await prisma.department.create({
    data: {
      name: "Synthetic administrative department",
      headId: admin.user.id,
    },
  })
  const denied = await call(
    "/profile/specialist",
    admin.token,
    "PUT",
    specialist(admin.employee!.updatedAt),
  )
  assert.equal(denied.status, 403)
  for (const actor of [
    owner,
    await account("client", "USER", true),
    admin,
    await account("superadmin", "SUPERADMIN", true),
    await account("unlinked"),
  ]) {
    const response = await call("/profile", actor.token)
    assert.equal(response.status, 200)
    const body = await profileBody(response)
    assert.deepEqual(Object.keys(body).sort(), [
      "about",
      "bannerUrl",
      "employee",
      "imageUrl",
      "specialist",
      "user",
    ])
    // About is the caller's own profile text: the specialist bio for linked
    // Staff, otherwise their saved About (none in this fixture).
    assert.equal(body.about, body.specialist ? body.specialist.bio : "")
    assert.equal(body.user.id, actor.user.id)
    assert.deepEqual(Object.keys(body.user).sort(), [
      "accountDeletedAt",
      "contactNumber",
      "createdAt",
      "department",
      "departmentId",
      "email",
      "fullName",
      "headOf",
      "id",
      "imageUrl",
      "isActive",
      "permissions",
      "position",
      "role",
      "team",
      "teamId",
    ])
    const expectedHead =
      actor.user.id === owner.user.id
        ? head
        : actor.user.id === admin.user.id
          ? adminHead
          : null
    assert.deepEqual(
      body.user.headOf,
      expectedHead ? { id: expectedHead.id, name: expectedHead.name } : null,
    )
    if (body.employee)
      assert.deepEqual(Object.keys(body.employee).sort(), [
        "department",
        "employeeId",
        "employmentType",
        "position",
        "startDate",
        "status",
        "team",
      ])
    if (body.specialist)
      assert.deepEqual(Object.keys(body.specialist).sort(), [
        "bio",
        "imageUrl",
        "projects",
        "socialLinks",
        "specialties",
        "updatedAt",
      ])

    assert.equal(
      body.employee?.employeeId ?? null,
      actor.user.role === "USER" ? null : (actor.employee?.employeeId ?? null),
    )
    assert.equal(
      Boolean(body.specialist),
      actor.user.role === "STAFF" && actor.employee !== null,
    )
    assert.doesNotMatch(
      JSON.stringify(body),
      /passwordHash|refreshToken|profileImagePath|compensationSnapshot/,
    )
  }
  const before = await state(prisma)
  const response = await call("/profile", owner.token, "PATCH", {
    ...personal,
    id: foreign.user.id,
    userId: foreign.user.id,
    employeeId: foreign.employee!.id,
    role: "SUPERADMIN",
    permissions: ["*"],
    email: foreign.user.email,
    isActive: false,
    departmentId: head.id,
    teamId: "forged",
    headOf: null,
    passwordHash: "forged",
  })
  assert.equal(response.status, 200)
  assert.equal((await profileBody(response)).user.id, owner.user.id)
  const after = await state(prisma)
  const mask = ([users, employees, ...other]: Awaited<
    ReturnType<typeof state>
  >) => [
    users.map((row) =>
      row.id === owner.user.id
        ? { ...row, fullName: null, contactNumber: null, updatedAt: null }
        : row,
    ),
    employees.map((row) =>
      row.userId === owner.user.id
        ? { ...row, fullName: null, contactNumber: null, updatedAt: null }
        : row,
    ),
    ...other,
  ]
  assert.deepEqual(mask(after), mask(before))
  assert.equal(after[0].find((row) => row.id === owner.user.id)?.fullName, name)
  assert.equal(
    after[1].find((row) => row.userId === owner.user.id)?.contactNumber,
    contact,
  )
})

test("PG-046-T016 preserves identity on no-op and rolls back User if Employee fails", async (t) => {
  const { prisma, db, owner, call } = await setup(t)
  assert.equal(
    (await call("/profile", owner.token, "PATCH", personal)).status,
    200,
  )
  const beforeNoop = await state(prisma)
  assert.equal(
    (await call("/profile", owner.token, "PATCH", personal)).status,
    200,
  )
  const afterNoop = await state(prisma)
  assert.deepEqual(afterNoop.slice(2), beforeNoop.slice(2))
  for (const i of [0, 1] as const) {
    t.diagnostic(
      JSON.stringify({
        entity: i === 0 ? "User" : "Employee",
        before: beforeNoop[i][0].updatedAt,
        after: afterNoop[i][0].updatedAt,
      }),
    )
    assert.deepEqual(
      afterNoop[i].map((row) => ({ ...row, updatedAt: null })),
      beforeNoop[i].map((row) => ({ ...row, updatedAt: null })),
    )
  }
  await prisma.session.updateMany({
    where: { userId: owner.user.id },
    data: { lastActiveAt: new Date(0) },
  })
  await db.exec(`CREATE FUNCTION pg046_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic employee fault'; END $$;
    CREATE TRIGGER pg046_fault BEFORE UPDATE ON "Employee" FOR EACH ROW EXECUTE FUNCTION pg046_fault();`)
  try {
    assert.equal(
      (
        await call("/profile", owner.token, "PATCH", {
          fullName: "Synthetic rollback",
          contactNumber: "",
        })
      ).status,
      500,
    )
    assert.deepEqual(await state(prisma), afterNoop)
    assert.ok(
      (
        await prisma.session.findFirstOrThrow({
          where: { userId: owner.user.id },
        })
      ).lastActiveAt!.getTime() > 0,
    )
  } finally {
    await db.exec(
      'DROP TRIGGER pg046_fault ON "Employee"; DROP FUNCTION pg046_fault();',
    )
  }
})

test("PG-046-T017 replaces exact specialist collections atomically", async (t) => {
  const { prisma, db, owner, call } = await setup(t)
  const path = "/profile/specialist"
  const payload = specialist(owner.employee!.updatedAt)
  const response = await call(path, owner.token, "PUT", payload)
  assert.equal(response.status, 200)
  const body = await profileBody(response)
  assert.deepEqual(body.specialist?.specialties, ["First", "Second"])
  const member = await prisma.employee.findUniqueOrThrow({
    where: { id: owner.employee!.id },
  })
  assert.equal(member.profileBio, "Synthetic bio")
  assert.equal(member.profileImageUrl, null)
  assert.deepEqual(
    (
      await prisma.specialistSocialLink.findMany({
        orderBy: { displayOrder: "asc" },
      })
    ).map(({ platform, url, displayOrder }) => [platform, url, displayOrder]),
    [
      ["Z", "https://pg046.test/a%20b", 0],
      ["A", "https://pg046.test/b", 1],
    ],
  )
  assert.deepEqual(
    (
      await prisma.specialistPortfolioProject.findMany({
        orderBy: { displayOrder: "asc" },
      })
    ).map(({ title, isPublished, contribution }) => [
      title,
      isPublished,
      contribution,
    ]),
    [
      ["Z", false, null],
      ["A", true, "Scope"],
    ],
  )
  const before = await state(prisma)
  for (const invalid of [
    { updatedAt: "not a date" },
    { bio: null },
    { bio: undefined },
    { imageUrl: "https://synthetic@example.test/" },
  ])
    assert.equal(
      (await call(path, owner.token, "PUT", { ...payload, ...invalid })).status,
      400,
    )
  assert.deepEqual(await state(prisma), before)
  await db.exec(`CREATE FUNCTION pg046_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic project fault'; END $$;
    CREATE TRIGGER pg046_fault BEFORE INSERT ON "SpecialistPortfolioProject" FOR EACH ROW EXECUTE FUNCTION pg046_fault();`)
  try {
    assert.equal(
      (
        await call(path, owner.token, "PUT", {
          ...specialist(member.updatedAt),
          bio: "Rollback",
        })
      ).status,
      500,
    )
    assert.deepEqual(await state(prisma), before)
  } finally {
    await db.exec(
      'DROP TRIGGER pg046_fault ON "SpecialistPortfolioProject"; DROP FUNCTION pg046_fault();',
    )
  }
})

test("PG-046-T018 validates media and compensates failed persistence", async (t) => {
  const {
    prisma,
    db,
    owner,
    call,
    uploads,
    removed,
    setOutage,
    staged,
    setRemoveFault,
  } = await setup(t)
  const path = "/profile/images"
  const dataUrl = await image()
  const oversizedPng = Buffer.from(dataUrl.split(",")[1], "base64")
  oversizedPng.writeUInt32BE(5100, 16)
  oversizedPng.writeUInt32BE(5100, 20)
  oversizedPng.writeUInt32BE(crc32(oversizedPng.subarray(12, 29)), 29)
  const oversizedPixels =
    "data:image/png;base64," + oversizedPng.toString("base64")
  const before = await state(prisma)
  for (const invalid of [
    dataUrl.replace("/png", "/jpeg"),
    oversizedPixels,
    "data:image/png;base64,!",
    "data:image/png;base64,AA==",
    "data:image/png;base64,",
  ])
    assert.equal(
      (
        await call(path, owner.token, "POST", {
          kind: "avatar",
          dataUrl: invalid,
        })
      ).status,
      400,
    )
  for (const [target, method, body] of [
    [path, "POST", { kind: "avatar", dataUrl: "x".repeat(3 * 1024 * 1024) }],
    ["/profile/specialist", "PUT", { bio: "x".repeat(128 * 1024) }],
  ] as const) {
    const oversized = await call(target, owner.token, method, body)
    assert.equal(oversized.status, 413)
    assert.doesNotMatch(await oversized.text(), /x{100}/)
  }
  assert.deepEqual(uploads, [])
  await db.exec(`CREATE FUNCTION pg046_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic media fault'; END $$;
    CREATE TRIGGER pg046_fault BEFORE UPDATE ON "Employee" FOR EACH ROW EXECUTE FUNCTION pg046_fault();`)
  try {
    assert.equal(
      (await call(path, owner.token, "POST", { kind: "avatar", dataUrl }))
        .status,
      500,
    )
    assert.equal(uploads.length, 1)
    assert.deepEqual(removed, uploads)
    assert.deepEqual([...staged], [])
    assert.deepEqual(await state(prisma), before)
    setRemoveFault()
    assert.equal(
      (await call(path, owner.token, "POST", { kind: "avatar", dataUrl }))
        .status,
      500,
    )
    assert.deepEqual(removed, uploads)
    assert.deepEqual([...staged], [uploads[1]])
    assert.deepEqual(await state(prisma), before)
  } finally {
    await db.exec(
      'DROP TRIGGER pg046_fault ON "Employee"; DROP FUNCTION pg046_fault();',
    )
  }
  setOutage()
  assert.equal(
    (await call(path, owner.token, "POST", { kind: "avatar", dataUrl })).status,
    503,
  )
  assert.deepEqual(await state(prisma), before)
})

test("PG-046-T019 verifies credential and session effects independently", async (t) => {
  const { prisma, owner, foreign, call } = await setup(t)
  const second = await issueSession(owner.user)
  const path = "/change-password"
  const before = await state(prisma)
  for (const [current, replacement] of [
    ["wrong", newPassword],
    [oldPassword, "weak"],
    [oldPassword, "Aa0!" + "x".repeat(1021)],
  ])
    assert.equal(
      (
        await call(path, owner.token, "POST", {
          currentPassword: current,
          newPassword: replacement,
        })
      ).status,
      400,
    )
  assert.deepEqual(await state(prisma), before)
  const changed = await call(path, owner.token, "POST", {
    currentPassword: oldPassword,
    newPassword,
    userId: foreign.user.id,
  })
  assert.equal(changed.status, 204)
  assert.equal(await changed.text(), "")
  const stored = await prisma.user.findUniqueOrThrow({
    where: { id: owner.user.id },
  })
  assert.ok(await verifyPassword(newPassword, stored.passwordHash))
  assert.equal(await verifyPassword(oldPassword, stored.passwordHash), false)
  assert.deepEqual(
    await prisma.user.findUniqueOrThrow({ where: { id: foreign.user.id } }),
    foreign.user,
  )
  for (const token of [owner.token, second.token])
    assert.equal((await call("/profile", token)).status, 200)
  for (const [password, status] of [
    [oldPassword, 401],
    [newPassword, 200],
  ] as const)
    assert.equal(
      (
        await call("/login", null, "POST", {
          email: owner.user.email,
          password,
        })
      ).status,
      status,
    )
})
