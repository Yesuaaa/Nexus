import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import { SignJWT } from "jose"
import { Role } from "../src/generated/prisma/client.js"
import { clearAuthRateLimitsForTests } from "../src/features/auth/auth.limiter.js"
import { hashPassword } from "../src/features/auth/auth.password.js"
import { isCalendarDateTime } from "../src/shared/validation.js"
import { startPgliteApp, testImageStorage } from "./support/pglite-app.js"

const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BASE64}`

type SessionPayload = {
  token: string
  refreshToken: string
  expiresIn: number
  user: {
    id: string
    email: string
    role: string
    isActive: boolean
  }
}

test(
  "mobile security certification: auth, RBAC, IDOR, validation, uploads, and rate limits",
  { timeout: 120_000 },
  async (t) => {
    const previousNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = "test"
    t.after(() => {
      clearAuthRateLimitsForTests()
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = previousNodeEnv
    })

    const { base, prisma } = await startPgliteApp(t, {
      imageStorage: testImageStorage,
    })

    async function api(
      path: string,
      options: {
        method?: string
        token?: string
        body?: unknown
        rawBody?: string
        headers?: Record<string, string>
      } = {},
    ) {
      const headers: Record<string, string> = {
        "user-agent": "Nexus-Mobile-Security-Cert",
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.body !== undefined || options.rawBody !== undefined
          ? { "content-type": "application/json" }
          : {}),
        ...options.headers,
      }
      const response = await fetch(`${base}${path}`, {
        method:
          options.method ??
          (options.body !== undefined || options.rawBody !== undefined
            ? "POST"
            : "GET"),
        headers,
        body:
          options.rawBody !== undefined
            ? options.rawBody
            : options.body !== undefined
              ? JSON.stringify(options.body)
              : undefined,
      })
      return response
    }

    const strongPassword = "MobileCert123!@#"

    async function registerClient(email: string): Promise<SessionPayload> {
      const response = await api("/auth/register", {
        body: {
          email,
          password: strongPassword,
          fullName: "Certified Mobile Client",
          contactNumber: "09123456789",
          role: "SUPERADMIN",
          isActive: false,
        },
      })
      assert.equal(response.status, 201)
      const data = (await response.json()) as SessionPayload & {
        user: Record<string, unknown>
      }
      assert.equal(data.user.role, "USER")
      assert.equal(data.user.isActive, true)
      assert.equal("passwordHash" in data.user, false)
      return data
    }

    const clientA = await registerClient("cert.client.a@example.com")
    const clientB = await registerClient("cert.client.b@example.com")

    const department = await prisma.department.create({
      data: { name: "Mobile Security Dept", code: "MSEC" },
    })
    const staffUser = await prisma.user.create({
      data: {
        email: "cert.staff@example.com",
        fullName: "Certified Staff",
        contactNumber: "09171234567",
        passwordHash: await hashPassword(strongPassword),
        role: Role.STAFF,
        isActive: true,
        departmentId: department.id,
      },
    })
    await prisma.department.update({
      where: { id: department.id },
      data: { headId: staffUser.id },
    })
    const staffLoginRes = await api("/auth/login", {
      body: { email: staffUser.email, password: strongPassword },
    })
    assert.equal(staffLoginRes.status, 200)
    const staffSession = (await staffLoginRes.json()) as SessionPayload

    const service = await prisma.service.create({
      data: {
        name: "Mobile Security Audit Service",
        description: "End-to-end mobile backend security review",
        departments: { connect: { id: department.id } },
        packages: {
          create: {
            name: "Standard",
            description: "Standard package",
            pricingModel: "FIXED",
            amount: "2500",
            isPricingPublic: true,
          },
        },
      },
      include: { packages: true },
    })

    // Create a valid service request + accepted conversation + project + workflow file for Client A
    const createReqRes = await api("/client/service-requests", {
      token: clientA.token,
      body: {
        serviceId: service.id,
        packageId: service.packages[0].id,
        preferredSpecialistId: null,
        submissionKey: randomUUID(),
        goals: "Verify mobile booking security",
        requirements: "Strict validation and isolation",
        expectedTimeline: "4 weeks",
        additionalDetails: "No special notes",
      },
    })
    assert.equal(createReqRes.status, 201)
    const { serviceRequest } = (await createReqRes.json()) as {
      serviceRequest: { id: string }
    }
    const requestAId = serviceRequest.id

    // Accept requestA into department so conversation & workflow are active
    await prisma.serviceRequest.update({
      where: { id: requestAId },
      data: {
        acceptedDepartmentId: department.id,
        status: "UNDER_REVIEW",
      },
    })
    const conversationA = await prisma.requestConversation.create({
      data: {
        clientId: clientA.user.id,
        departmentId: department.id,
        bookings: { connect: { id: requestAId } },
      },
    })
    await prisma.requestWorkflow.create({
      data: {
        requestId: requestAId,
        state: "CONSULTATION",
      },
    })
    const clientVisibleFile = await prisma.workflowFile.create({
      data: {
        requestId: requestAId,
        uploaderId: staffUser.id,
        uploadId: randomUUID(),
        name: "public-brief.txt",
        mimeType: "text/plain",
        size: 5,
        sha256: "0".repeat(64),
        data: Buffer.from("hello", "utf8"),
        clientVisible: true,
      },
    })
    const internalOnlyFile = await prisma.workflowFile.create({
      data: {
        requestId: requestAId,
        uploaderId: staffUser.id,
        uploadId: randomUUID(),
        name: "internal-audit.txt",
        mimeType: "text/plain",
        size: 6,
        sha256: "1".repeat(64),
        data: Buffer.from("secret", "utf8"),
        clientVisible: false,
      },
    })
    const projectA = await prisma.project.create({
      data: {
        name: "Client A Project",
        description: "Private project for client A",
        clientId: clientA.user.id,
        requestId: requestAId,
        status: "IN_PROGRESS",
        startDate: new Date(),
      },
    })

    await t.test(
      "1. security headers and safe response invariants",
      async () => {
        const health = await api("/health")
        assert.equal(health.status, 200)
        assert.equal(health.headers.get("x-content-type-options"), "nosniff")
        assert.equal(health.headers.get("x-frame-options"), "DENY")
        assert.equal(health.headers.get("referrer-policy"), "no-referrer")
        assert.equal(health.headers.get("cache-control"), "no-store")
        assert.equal(health.headers.get("x-powered-by"), null)
        assert.equal(health.headers.get("set-cookie"), null)
      },
    )

    await t.test(
      "2. rejects missing, malformed, oversized, wrong-signature, and expired JWTs",
      async () => {
        const wrongSecretJwt = await new SignJWT({ sid: "fake-session" })
          .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
          .setSubject(clientA.user.id)
          .setIssuer("nexus-api")
          .setAudience("nexus-web")
          .setExpirationTime("5m")
          .sign(new TextEncoder().encode(randomBytes(32).toString("base64url")))

        const expiredJwt = await new SignJWT({ sid: "fake-session" })
          .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
          .setSubject(clientA.user.id)
          .setIssuer("nexus-api")
          .setAudience("nexus-web")
          .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
          .sign(new TextEncoder().encode(process.env.JWT_SECRET!))

        const oversizedToken = `a.${"b".repeat(4200)}.c`

        const protectedPaths = [
          "/auth/me",
          "/auth/profile",
          "/client/services",
          "/client/service-requests",
          "/request-conversations",
          "/project-conversations",
          "/projects",
          "/projects/calendar",
          "/request-workflows/billing",
        ]

        for (const path of protectedPaths) {
          assert.equal((await api(path)).status, 401, `${path} missing token`)
          assert.equal(
            (await api(path, { token: "not-a-jwt" })).status,
            401,
            `${path} malformed token`,
          )
          assert.equal(
            (await api(path, { token: oversizedToken })).status,
            401,
            `${path} oversized token`,
          )
          assert.equal(
            (await api(path, { token: wrongSecretJwt })).status,
            401,
            `${path} wrong signature`,
          )
          assert.equal(
            (await api(path, { token: expiredJwt })).status,
            401,
            `${path} expired token`,
          )
        }
      },
    )

    await t.test(
      "3. RBAC enforcement: non-USER roles blocked from client-only endpoints",
      async () => {
        for (const path of [
          "/client/services",
          "/client/service-requests",
          "/request-workflows/billing",
        ]) {
          const response = await api(path, { token: staffSession.token })
          assert.equal(
            response.status,
            403,
            `STAFF should be forbidden on ${path}`,
          )
        }
      },
    )

    await t.test(
      "4. refresh token rotation prevents replay and logout/deactivation revokes access immediately",
      async () => {
        const fresh = await registerClient("cert.rotation@example.com")
        const rotatedRes = await api("/auth/refresh", {
          body: { refreshToken: fresh.refreshToken },
        })
        assert.equal(rotatedRes.status, 200)
        const rotated = (await rotatedRes.json()) as {
          token: string
          refreshToken: string
        }
        assert.notEqual(rotated.refreshToken, fresh.refreshToken)

        // Replay old refresh token must fail (and revoke the compromised session)
        const replayRes = await api("/auth/refresh", {
          body: { refreshToken: fresh.refreshToken },
        })
        assert.equal(replayRes.status, 401)
        const afterReplay = await api("/auth/me", { token: rotated.token })
        assert.equal(afterReplay.status, 401)

        // Explicit logout invalidates an active access token immediately
        const activeSession = await registerClient("cert.logout@example.com")
        const logoutRes = await api("/auth/logout", {
          method: "POST",
          token: activeSession.token,
        })
        assert.equal(logoutRes.status, 204)
        const afterLogout = await api("/auth/me", {
          token: activeSession.token,
        })
        assert.equal(afterLogout.status, 401)

        // Deactivated account is immediately rejected
        const temp = await registerClient("cert.deactivate@example.com")
        await prisma.user.update({
          where: { id: temp.user.id },
          data: { isActive: false },
        })
        assert.equal((await api("/auth/me", { token: temp.token })).status, 401)
      },
    )

    await t.test(
      "5. IDOR & cross-tenant isolation across bookings, conversations, projects, and files",
      async () => {
        // Client B cannot cancel Client A's request
        const cancelRes = await api(
          `/client/service-requests/${requestAId}/cancel`,
          { method: "POST", token: clientB.token },
        )
        assert.equal(cancelRes.status, 409)

        // Client B cannot read, message, or mark-read Client A's request conversation
        assert.ok(
          [403, 404].includes(
            (
              await api(`/request-conversations/${requestAId}`, {
                token: clientB.token,
              })
            ).status,
          ),
        )
        assert.ok(
          [403, 404].includes(
            (
              await api(`/request-conversations/${requestAId}/messages`, {
                token: clientB.token,
                body: { body: "Intrusion", clientMessageId: randomUUID() },
              })
            ).status,
          ),
        )
        assert.ok(
          [403, 404].includes(
            (
              await api(`/request-conversations/${requestAId}/read`, {
                method: "PATCH",
                token: clientB.token,
              })
            ).status,
          ),
        )

        // Client B cannot access Client A's project or project conversation
        assert.equal(
          (await api(`/projects/${projectA.id}`, { token: clientB.token }))
            .status,
          404,
        )
        assert.ok(
          [403, 404].includes(
            (
              await api(`/project-conversations/${projectA.id}`, {
                token: clientB.token,
              })
            ).status,
          ),
        )

        // Client B cannot download Client A's workflow file
        assert.ok(
          [403, 404].includes(
            (
              await api(
                `/request-workflows/${requestAId}/files/${clientVisibleFile.id}`,
                { token: clientB.token },
              )
            ).status,
          ),
        )

        // Client A CAN download clientVisible file, CANNOT download internal-only file
        const okFile = await api(
          `/request-workflows/${requestAId}/files/${clientVisibleFile.id}`,
          { token: clientA.token },
        )
        assert.equal(okFile.status, 200)
        assert.equal(okFile.headers.get("x-content-type-options"), "nosniff")
        assert.equal(
          okFile.headers.get("content-security-policy"),
          "sandbox; default-src 'none'",
        )

        const blockedInternalFile = await api(
          `/request-workflows/${requestAId}/files/${internalOnlyFile.id}`,
          { token: clientA.token },
        )
        assert.equal(blockedInternalFile.status, 404)
      },
    )

    await t.test(
      "6. invalid JSON, oversized payloads (413), and malformed :id params (400)",
      async () => {
        // Malformed JSON
        const badJson = await api("/auth/login", {
          rawBody: "{not valid json",
        })
        assert.equal(badJson.status, 400)

        // Oversized payload on 16kb default route
        const hugeLogin = await api("/auth/login", {
          body: { email: "a@b.com", password: "x".repeat(20_000) },
        })
        assert.equal(hugeLogin.status, 413)

        // Oversized payload on 64kb booking route
        const hugeBooking = await api("/client/service-requests", {
          token: clientA.token,
          body: {
            serviceId: service.id,
            goals: "g".repeat(70_000),
            requirements: "r",
            expectedTimeline: "1w",
          },
        })
        assert.equal(hugeBooking.status, 413)

        // Malformed :id params (traversal, SQLi, overlong)
        const badIds = [
          encodeURIComponent("../etc/passwd"),
          encodeURIComponent("' OR 1=1--"),
          "a".repeat(85),
        ]
        for (const badId of badIds) {
          assert.equal(
            (await api(`/client/services/${badId}`, { token: clientA.token }))
              .status,
            400,
          )
          assert.equal(
            (
              await api(`/client/services/${badId}/specialists`, {
                token: clientA.token,
              })
            ).status,
            400,
          )
          assert.equal(
            (
              await api(`/client/service-requests/${badId}/cancel`, {
                method: "POST",
                token: clientA.token,
              })
            ).status,
            400,
          )
          assert.equal(
            (
              await api(`/request-conversations/${badId}`, {
                token: clientA.token,
              })
            ).status,
            400,
          )
          assert.equal(
            (
              await api(`/project-conversations/${badId}`, {
                token: clientA.token,
              })
            ).status,
            400,
          )
          assert.equal(
            (await api(`/projects/${badId}`, { token: clientA.token })).status,
            400,
          )
        }
      },
    )

    await t.test(
      "7. booking, chat, filter, and calendar-date validation edge cases",
      async () => {
        // NUL byte in booking fields rejected with 400 (never 500)
        const nulBooking = await api("/client/service-requests", {
          token: clientA.token,
          body: {
            serviceId: service.id,
            submissionKey: randomUUID(),
            goals: "Valid\u0000Goal",
            requirements: "Valid req",
            expectedTimeline: "2 weeks",
          },
        })
        assert.equal(nulBooking.status, 400)

        // Invalid record ID format for serviceId rejected with 400
        const badServiceId = await api("/client/service-requests", {
          token: clientA.token,
          body: {
            serviceId: "bad/id;drop table",
            submissionKey: randomUUID(),
            goals: "Goal",
            requirements: "Req",
            expectedTimeline: "2 weeks",
          },
        })
        assert.equal(badServiceId.status, 400)

        // Invalid filter query params rejected with 400
        for (const query of [
          "?page=-1",
          "?page=abc",
          "?status=INVALID_ENUM",
          "?sortOrder=sideways",
          `?search=${"s".repeat(101)}`,
          "?status=SUBMITTED&status=CANCELLED",
        ]) {
          assert.equal(
            (
              await api(`/client/service-requests${query}`, {
                token: clientA.token,
              })
            ).status,
            400,
            `Expected 400 for query ${query}`,
          )
        }

        // Chat validation: blank, >4000 chars, NUL byte, invalid UUIDv4
        const invalidMessages = [
          { body: "   ", clientMessageId: randomUUID() },
          { body: "a".repeat(4001), clientMessageId: randomUUID() },
          { body: "hi\u0000there", clientMessageId: randomUUID() },
          { body: "hello", clientMessageId: "not-a-uuid" },
        ]
        for (const payload of invalidMessages) {
          assert.equal(
            (
              await api(`/request-conversations/${requestAId}/messages`, {
                token: clientA.token,
                body: payload,
              })
            ).status,
            400,
          )
        }

        // Calendar date rollover check (backported from development)
        assert.equal(isCalendarDateTime("2026-02-30T10:00:00Z"), false)
        assert.equal(isCalendarDateTime("2026-02-28T10:00:00Z"), true)
        const impossibleMeeting = await api(
          `/request-conversations/${conversationA.id}/meetings`,
          {
            token: staffSession.token,
            body: {
              clientActionId: randomUUID(),
              bookingIds: [requestAId],
              title: "Impossible Date Meeting",
              startsAt: "2027-02-30T10:00:00Z",
              endsAt: "2027-02-30T11:00:00Z",
              location: "https://meet.example.com/test",
            },
          },
        )
        assert.equal(impossibleMeeting.status, 400)
      },
    )

    await t.test(
      "8. profile image and workflow file upload hardening (magic bytes, traversal, CONCLUDED)",
      async () => {
        // Spoofed JPEG magic bytes (actually HTML)
        const spoofedImage = await api("/auth/profile/images", {
          token: clientA.token,
          body: {
            kind: "avatar",
            dataUrl: `data:image/jpeg;base64,${Buffer.from("<html><script>alert(1)</script></html>").toString("base64")}`,
          },
        })
        assert.equal(spoofedImage.status, 400)

        // Unsupported SVG MIME type
        const svgImage = await api("/auth/profile/images", {
          token: clientA.token,
          body: {
            kind: "avatar",
            dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`,
          },
        })
        assert.equal(svgImage.status, 400)

        // Client (USER) cannot upload kind: "project"
        const projectKind = await api("/auth/profile/images", {
          token: clientA.token,
          body: { kind: "project", dataUrl: VALID_PNG_DATA_URL },
        })
        assert.equal(projectKind.status, 403)

        // Valid PNG avatar succeeds
        const validAvatar = await api("/auth/profile/images", {
          token: clientA.token,
          body: { kind: "avatar", dataUrl: VALID_PNG_DATA_URL },
        })
        assert.equal(validAvatar.status, 201)

        // Workflow file upload hardening: traversal name, dotfile, spoofed PDF magic bytes
        const badUploads = [
          {
            uploadId: randomUUID(),
            name: "../../etc/passwd.txt",
            mimeType: "text/plain",
            content: Buffer.from("abc").toString("base64"),
          },
          {
            uploadId: randomUUID(),
            name: ".hidden.txt",
            mimeType: "text/plain",
            content: Buffer.from("abc").toString("base64"),
          },
          {
            uploadId: randomUUID(),
            name: "fake.pdf",
            mimeType: "application/pdf",
            content: Buffer.from("NOT_A_PDF").toString("base64"),
          },
          {
            uploadId: randomUUID(),
            name: "binary.txt",
            mimeType: "text/plain",
            content: Buffer.from([0x61, 0x00, 0x62]).toString("base64"),
          },
        ]
        for (const payload of badUploads) {
          assert.equal(
            (
              await api(`/request-workflows/${requestAId}/files`, {
                token: clientA.token,
                body: payload,
              })
            ).status,
            400,
          )
        }

        // Backported CONCLUDED guard: file uploads blocked once request is CONCLUDED
        await prisma.serviceRequest.update({
          where: { id: requestAId },
          data: { status: "CONCLUDED" },
        })
        const concludedUpload = await api(
          `/request-workflows/${requestAId}/files`,
          {
            token: clientA.token,
            body: {
              uploadId: randomUUID(),
              name: "late.txt",
              mimeType: "text/plain",
              content: Buffer.from("too late").toString("base64"),
            },
          },
        )
        assert.equal(concludedUpload.status, 409)
      },
    )

    await t.test(
      "9. rate-limiting enforcement on /auth/change-password and /auth/login",
      async () => {
        // Production limit on /auth/change-password is 10 per minute (NODE_ENV=test uses production limit)
        let throttled = false
        for (let i = 0; i < 12; i += 1) {
          const response = await api("/auth/change-password", {
            token: clientB.token,
            body: {
              currentPassword: "WrongPassword123!",
              newPassword: "NewStrongPassword123!",
            },
          })
          if (response.status === 429) {
            assert.ok(Number(response.headers.get("retry-after")) >= 1)
            throttled = true
            break
          }
          assert.equal(response.status, 400)
        }
        assert.equal(
          throttled,
          true,
          "/auth/change-password must enforce 429 rate limiting",
        )

        // Login brute-force lockout after 10 failures
        let loginLocked = false
        for (let i = 0; i < 12; i += 1) {
          const response = await api("/auth/login", {
            body: {
              email: clientB.user.email,
              password: "WrongPassword123!",
            },
          })
          if (response.status === 429) {
            loginLocked = true
            break
          }
          assert.equal(response.status, 401)
        }
        assert.equal(
          loginLocked,
          true,
          "/auth/login must lock out repeated failures with 429",
        )
      },
    )
  },
)
