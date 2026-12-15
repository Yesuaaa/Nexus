import { createServer, type Server, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { expect, test, type Page } from "@playwright/test"
import type {
  ConversationSummary,
  RequestMessage,
  ConversationMeeting,
} from "../../src/features/request-conversations/api/request-conversations-api"
import type { Workflow } from "../../src/features/request-workflow/model/workflow"
import { regressionAppearance } from "../regression-support"
import { defaultPreferences } from "../../src/features/settings/api/settings-api"

let server: Server
let streamOrigin: string
const connections = new Set<ServerResponse>()
const emit = (event = "messages-changed") => {
  for (const response of connections)
    response.write(`event: ${event}\ndata: {}\n\n`)
}
test.beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*")
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Accept")
    if (request.method === "OPTIONS") {
      response.writeHead(204).end()
      return
    }
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    })
    response.write(
      "event: connected\ndata: {}\n\nevent: messages-changed\ndata: {}\n\n",
    )
    connections.add(response)
    response.on("close", () => connections.delete(response))
  }).listen(0, "127.0.0.1")
  await new Promise<void>((resolve) => server.once("listening", resolve))
  streamOrigin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
test.afterAll(async () => {
  for (const response of connections) response.end()
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

function stateFixture(accepted = true) {
  return {
    accepted,
    messages: [] as RequestMessage[],
    failAfterSave: false,
    ids: [] as string[],
    offline: false,
    listError: false,
    listReads: 0,
    messageHistoryVersion: undefined as number | undefined,
    conversations: null as ConversationSummary[] | null,
    moreConversations: [] as ConversationSummary[],
    threadMessages: new Map<string, RequestMessage[]>(),
    meetings: new Map<string, ConversationMeeting[]>(),
    workflowOverrides: new Map<string, Partial<Workflow>>(),
    deletedConversations: new Set<string>(),
    failDelete: false,
  }
}

function isArchived(conversation: ConversationSummary) {
  return conversation.bookings
    ? conversation.bookings.every((booking) =>
        ["CLOSED", "CANCELLED", "CONCLUDED"].includes(booking.status),
      )
    : conversation.status === "ARCHIVED"
}

async function mock(
  page: Page,
  state: ReturnType<typeof stateFixture>,
  role: "USER" | "STAFF" | "ADMIN" | "SUPERADMIN",
  isHead = true,
) {
  const actorId = role === "USER" ? "client-1" : "head-1"
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "conversation-session"),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    expect(request.headers().authorization).toBe("Bearer conversation-session")
    if (url.pathname === "/api/project-conversations")
      return route.fulfill({
        json: { conversations: [], nextCursor: null, unreadCount: 0 },
      })
    const booking = {
      id: "booking-1",
      title: "Website request",
      status: state.accepted
        ? ("UNDER_REVIEW" as const)
        : ("SUBMITTED" as const),
      acceptedDepartmentId: state.accepted ? "design" : null,
      packageName: "Business Website",
      expectedTimeline: "Six weeks",
      preferredSpecialistName: null,
      createdAt: "2026-10-30T08:00:00Z",
      updatedAt: "2026-10-30T08:00:00Z",
      service: { id: "web", name: "Website Development" },
      projectGoals: "Reach customers",
      projectRequirements: "Five accessible pages",
      additionalDetails: null,
      client: {
        fullName: "Mara Client",
        email: "client@example.com",
        contactNumber: "09123456789",
      },
    }
    if (url.pathname === "/api/auth/me")
      return route.fulfill({
        json: {
          user: {
            id: actorId,
            fullName: role === "USER" ? "Mara Client" : "Dani Head",
            email: `${actorId}@example.com`,
            contactNumber: null,
            role,
            isActive: true,
            permissions: ["dashboard:read", "profile:read"],
            headOf:
              role === "STAFF" && isHead
                ? { id: "design", name: "Design" }
                : null,
            createdAt: "2026-01-01T00:00:00Z",
          },
        },
      })
    if (url.pathname === "/api/auth/settings")
      return route.fulfill({
        json: {
          preferences: {
            ...defaultPreferences,
            appearance: regressionAppearance,
          },
          sessions: [],
        },
      })
    if (url.pathname === "/api/request-conversations") {
      state.listReads++
      if (state.listError)
        return route.fulfill({
          status: 503,
          json: { error: "Couldn't load conversations." },
        })
      const archived = url.searchParams.get("view") === "archived"
      const inView = (conversation: ConversationSummary) =>
        isArchived(conversation) === archived &&
        (!archived || !state.deletedConversations.has(conversation.id))
      const withStatus = (conversation: ConversationSummary) => ({
        ...conversation,
        status: isArchived(conversation) ? "ARCHIVED" : "ACTIVE",
      })
      const more = state.moreConversations.filter(inView).map(withStatus)
      return route.fulfill({
        json: {
          conversations: url.searchParams.has("before")
            ? more
            : (
                state.conversations ??
                (state.accepted
                  ? [
                      {
                        id: booking.id,
                        status: booking.status,
                        title: booking.title,
                        referenceNumber: null,
                        updatedAt: booking.updatedAt,
                        service: booking.service,
                        client: { id: "client-1", fullName: "Mara Client" },
                        acceptedDepartment: {
                          id: "design",
                          name: "Design",
                          head: {
                            id: "head-1",
                            fullName: "Dani Head",
                            imageUrl:
                              "https://profile-test.supabase.co/storage/v1/object/public/service-images/profile.png",
                          },
                        },
                        lastMessage: state.messages.at(-1) ?? null,
                      },
                    ]
                  : [])
              )
                .filter(inView)
                .map(withStatus),
          nextCursor:
            !url.searchParams.has("before") && more.length
              ? "older-services"
              : null,
          unreadCount: state.conversations
            ?.filter((row) => !isArchived(row))
            .reduce((total, row) => total + (row.unreadCount ?? 0), 0),
        },
      })
    }
    if (["/api/request-inbox", "/api/service-requests"].includes(url.pathname))
      return route.fulfill({
        json: {
          department: { id: "design", name: "Design" },
          serviceRequests: [booking],
          total: 1,
          page: 1,
          pageSize: 10,
        },
      })
    if (
      [
        "/api/request-inbox/booking-1",
        "/api/service-requests/booking-1",
      ].includes(url.pathname)
    )
      return route.fulfill({ json: { serviceRequest: booking } })
    if (url.pathname === "/api/services/web/specialists")
      return route.fulfill({
        json: {
          specialists: [
            {
              id: "specialist-1",
              fullName: "Dani Head",
              position: "Designer",
              department: { id: "design", name: "Design" },
            },
            {
              id: "specialist-2",
              fullName: "Dani Head",
              position: "Designer",
              department: { id: "design", name: "Design" },
            },
          ],
        },
      })
    if (url.pathname.endsWith("/accept")) {
      state.accepted = true
      emit()
      return route.fulfill({
        json: {
          serviceRequest: {
            ...booking,
            status: "UNDER_REVIEW",
            acceptedDepartmentId: "design",
          },
        },
      })
    }
    if (url.pathname === "/api/request-conversations/booking-1/events") {
      if (state.offline)
        return route.fulfill({
          status: 503,
          json: { error: "Realtime unavailable" },
        })
      return route.continue({ url: `${streamOrigin}/events` })
    }
    if (url.pathname === "/api/request-conversations/booking-1/messages") {
      if (request.method() === "GET") {
        const ids = new Set(url.searchParams.get("ids")?.split(","))
        return route.fulfill({
          json: {
            messages: state.messages.filter((message) => ids.has(message.id)),
          },
        })
      }
      const input = request.postDataJSON() as {
        body: string
        clientMessageId: string
        replyToId?: string
      }
      state.ids.push(input.clientMessageId)
      let message = state.messages.find(
        (message) => message.clientMessageId === input.clientMessageId,
      )
      if (!message) {
        const original = state.messages.find(
          (row) => row.id === input.replyToId,
        )
        message = {
          id: `message-${state.messages.length}`,
          body: input.body,
          editedAt: null,
          deletedAt: null,
          purgeAt: null,
          clientMessageId: input.clientMessageId,
          sender: {
            id: actorId,
            fullName: role === "USER" ? "Mara Client" : "Dani Head",
          },
          createdAt: new Date().toISOString(),
          replyTo: original
            ? {
                id: original.id,
                body: original.body,
                deletedAt: original.deletedAt,
                sender: original.sender,
              }
            : null,
        }
        state.messages.push(message)
        emit()
      }
      if (state.failAfterSave) {
        state.failAfterSave = false
        return route.fulfill({
          status: 503,
          json: { error: "Connection interrupted. Try again." },
        })
      }
      return route.fulfill({ status: 201, json: { message } })
    }
    if (url.pathname === "/api/request-conversations/booking-1") {
      const before = url.searchParams.get("before")
      const end = before
        ? state.messages.findIndex((row) => row.id === before)
        : state.messages.length
      const start = Math.max(0, end - 50)
      return route.fulfill({
        json: {
          archived: false,
          conversation: state.accepted
            ? {
                id: booking.id,
                bookings: [
                  {
                    id: booking.id,
                    title: booking.title,
                    referenceNumber: null,
                    status: booking.status,
                    packageName: booking.packageName,
                    serviceName: booking.service.name,
                    workflowState: "CONSULTATION",
                    previousWorkflowState: null,
                    createdAt: booking.createdAt,
                    updatedAt: booking.updatedAt,
                  },
                ],
                bookingCount: 1,
                department: { id: "design", name: "Design" },
                head: {
                  id: "head-1",
                  fullName: "Dani Head",
                  specialistId: "specialist-1",
                  imageUrl:
                    "https://profile-test.supabase.co/storage/v1/object/public/service-images/profile.png",
                },
              }
            : null,
          canSend: state.accepted,
          messages: state.messages.slice(start, end),
          messageHistoryVersion: state.messageHistoryVersion,
          nextCursor: start ? state.messages[start]!.id : null,
        },
      })
    }
    const serviceThreads = state.conversations?.concat(state.moreConversations)
    const workflowBooking = serviceThreads
      ?.flatMap((row) => row.bookings ?? [])
      .find(
        (booking) => url.pathname === `/api/request-workflows/${booking.id}`,
      )
    const workflowThread =
      serviceThreads
        ?.flatMap(
          (row) =>
            row.bookings?.map((booking) => ({
              ...row,
              ...booking,
              service: { name: booking.serviceName },
            })) ?? [row],
        )
        .find((row) => url.pathname === `/api/request-workflows/${row.id}`) ??
      (url.pathname === "/api/request-workflows/booking-1"
        ? {
            ...booking,
            referenceNumber: null,
            client: { id: "client-1", fullName: "Mara Client" },
            acceptedDepartment: { id: "design", name: "Design" },
          }
        : null)
    if (workflowThread) {
      const workflow: Workflow = {
        request: {
          id: workflowThread.id,
          referenceNumber: workflowThread.referenceNumber,
          title: workflowThread.title,
          serviceName: workflowThread.service.name,
          packageName: null,
          pricingModel: "CUSTOM_QUOTE",
          goals: "Reach customers",
          requirements: `Requirements for ${workflowThread.referenceNumber}`,
          expectedTimeline: "Six weeks",
          client: workflowThread.client,
          department: workflowThread.acceptedDepartment,
        },
        state:
          workflowBooking?.workflowState ??
          (workflowThread.status === "CANCELLED"
            ? "CANCELLED"
            : workflowThread.status === "CLOSED"
              ? "ON_HOLD"
              : "CONSULTATION"),
        previousState: null,
        version: 1,
        nextAction:
          "Discuss the service requirements with your department head.",
        consultationRequired: false,
        quotationApprovalRequired: false,
        permissions: {
          manage:
            role === "STAFF" &&
            !["CLOSED", "CANCELLED"].includes(workflowThread.status),
          isClient: role === "USER",
          approveQuotation: false,
          verifyPayment: false,
        },
        requirements: [],
        files: [],
        consultations: [],
        quotations: [],
        approval: null,
        agreement: null,
        payment: null,
        project: null,
        events: workflowBooking
          ? [
              {
                id: `event-${workflowThread.id}`,
                type: "BOOKING_ACCEPTED",
                summary: `${workflowThread.service.name} was added to this conversation.`,
                entityId: null,
                createdAt: workflowThread.updatedAt,
                actor: null,
              },
            ]
          : [],
      }
      return route.fulfill({
        json: {
          ...workflow,
          ...state.workflowOverrides.get(workflowThread.id),
        },
      })
    }
    const thread = serviceThreads?.find(
      (row) =>
        url.pathname === `/api/request-conversations/${row.id}` ||
        url.pathname.startsWith(`/api/request-conversations/${row.id}/`),
    )
    if (thread) {
      const archived = isArchived(thread)
      if (
        request.method() === "DELETE" &&
        url.pathname === `/api/request-conversations/${thread.id}`
      ) {
        if (state.failDelete)
          return route.fulfill({
            status: 503,
            json: { error: "Couldn't delete this conversation. Try again." },
          })
        if (!archived)
          return route.fulfill({
            status: 409,
            json: {
              error: "Only closed or cancelled conversations can be deleted.",
            },
          })
        state.deletedConversations.add(thread.id)
        return route.fulfill({ json: { ok: true } })
      }
      if (archived && state.deletedConversations.has(thread.id))
        return route.fulfill({
          status: 404,
          json: { error: "Conversation not found" },
        })
      if (url.pathname.endsWith("/events"))
        return route.fulfill({
          contentType: "text/event-stream",
          body: "event: connected\ndata: {}\n\n",
        })
      if (url.pathname.endsWith("/read")) {
        thread.unreadCount = 0
        return route.fulfill({
          json: {
            ok: true,
            unreadCount: state.conversations!.reduce(
              (total, row) => total + (row.unreadCount ?? 0),
              0,
            ),
            conversationUnreadCount: 0,
          },
        })
      }
      if (url.pathname === `/api/request-conversations/${thread.id}`)
        return route.fulfill({
          json: {
            archived,
            selectedBookingId: thread.bookings?.[0]?.id ?? null,
            conversation: {
              id: thread.id,
              status: archived ? "ARCHIVED" : "ACTIVE",
              department: thread.acceptedDepartment,
              head: thread.acceptedDepartment?.head,
              client: {
                ...thread.client,
                email: "client@example.com",
                contactNumber: null,
              },
              bookings: thread.bookings,
              bookingCount: thread.bookings?.length ?? 1,
            },
            canSend: !archived,
            messages: state.threadMessages.get(thread.id) ?? [],
            meetings: state.meetings.get(thread.id) ?? [],
            nextCursor: null,
          },
        })
    }
    return route.fulfill({ status: 404, json: { error: "Unexpected request" } })
  })
}

async function showBookingInfo(page: Page) {
  await page
    .getByRole("button", { name: "Show conversation information" })
    .click()
  await page.getByRole("tab", { name: "Booked services" }).click()
  return page.getByRole("complementary", { name: "Request context" })
}

async function openBooking(page: Page, role: "USER" | "STAFF") {
  await page.goto(
    role === "USER" ? "/booked-services?booking=booking-1" : "/request-inbox",
  )
  if (role === "STAFF") {
    await page
      .getByRole("button", {
        name: "More actions for request booking-1",
        exact: true,
      })
      .click()
    await page
      .getByRole("menuitem", { name: "Review request", exact: true })
      .click()
  }
  await expect(
    page.getByRole("dialog", {
      name: role === "STAFF" ? "Website Development" : "Booking details",
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Request conversation" }),
  ).toHaveCount(0)
}

async function openMessages(page: Page, role: "USER" | "STAFF") {
  await openBooking(page, role)
  await page
    .getByRole("link", { name: "Open request workspace", exact: true })
    .click()
  await expect(page).toHaveURL(/\/messages\?request=booking-1$/)
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

test.use({ reducedMotion: "reduce" })

test("Service Messages search finds booking references and keeps the shared thread", async ({
  page,
}) => {
  await mock(page, sharedFixture(), "STAFF")
  await page.goto("/messages?scope=service")
  const rail = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  const search = rail.getByRole("searchbox", {
    name: "Search conversations",
    exact: true,
  })
  await search.fill("SR-101")
  await expect(
    rail.locator('[data-conversation-id="shared-design"]'),
  ).toBeVisible()
  await search.fill("  mara   design  ")
  await expect(
    rail.locator('[data-conversation-id="shared-design"]'),
  ).toBeVisible()
  await search.fill("unknown booking")
  await expect(
    rail.getByText("No conversations found.", { exact: true }),
  ).toBeVisible()
  await rail
    .getByRole("button", { name: "Clear conversation search", exact: true })
    .click()
  await rail
    .locator('[data-conversation-id="shared-design"]')
    .getByRole("link")
    .click()
  await expect(
    page.getByRole("region", { name: "Request conversation", exact: true }),
  ).toBeVisible()
})

function sharedSeoWorkflow(): Workflow {
  return {
    request: {
      id: "seo",
      referenceNumber: "SR-102",
      title: "SEO request",
      serviceName: "SEO",
      packageName: null,
      pricingModel: "CUSTOM_QUOTE",
      goals: "",
      requirements: "",
      expectedTimeline: "Six weeks",
      client: { id: "client-1", fullName: "Mara Client" },
      department: { id: "design", name: "Design" },
    },
    state: "QUOTATION_PENDING",
    previousState: null,
    version: 1,
    nextAction: "",
    consultationRequired: false,
    quotationApprovalRequired: false,
    permissions: {
      manage: false,
      isClient: true,
      approveQuotation: false,
      verifyPayment: false,
    },
    requirements: [],
    files: [],
    consultations: [],
    quotations: [],
    events: [],
    approval: null,
    agreement: null,
    payment: null,
    project: null,
  }
}

for (const role of ["USER", "STAFF"] as const) {
  for (const hasAgreement of [true, false]) {
    test(`pending payment card faces the client in the ${role} view (${hasAgreement ? "agreement event" : "payment event"})`, async ({
      page,
    }) => {
      const state = sharedFixture()
      const workflow = sharedSeoWorkflow()
      const createdAt = "2026-10-30T10:15:00Z"
      workflow.state = "AGREEMENT_PAYMENT_PENDING"
      workflow.checkoutMode = "xendit-test"
      workflow.permissions.manage = role === "STAFF"
      workflow.permissions.isClient = role === "USER"
      workflow.payment = {
        id: "seo-payment",
        mandatory: true,
        amount: "125.00",
        currency: "PHP",
        status: "PENDING",
        proofFileId: null,
        reference: null,
      }
      if (hasAgreement) {
        workflow.approval = {
          quotationId: "seo-quote",
          amount: "125.00",
          currency: "PHP",
          approvedById: "client-1",
          approvedAt: createdAt,
        }
        workflow.agreement = {
          id: "seo-agreement",
          mandatory: false,
          status: "APPROVED",
          documentFileId: null,
          signedFileId: null,
        }
      }
      workflow.events = [
        {
          id: "payment-card-event",
          type: hasAgreement ? "AGREEMENT_CONFIRMED" : "PAYMENT_CREATED",
          summary: "Payment requested",
          entityId: hasAgreement ? "seo-agreement" : "seo-payment",
          createdAt,
          actor: { id: "client-1", fullName: "Mara Client" },
        },
      ]
      state.workflowOverrides.set("seo", workflow)
      await mock(page, state, role)
      await page.goto("/messages?request=shared-design")

      const card = page.getByRole("article").filter({
        has: page.getByRole("heading", {
          name: "Payment requirement",
          exact: true,
        }),
      })
      await expect(card).toBeVisible()
      await expect(card).toHaveClass(
        role === "USER" ? /\bmr-auto\b/ : /\bml-auto\b/,
      )
      const checkout = card.getByRole("button", { name: "Pay with Xendit" })
      if (role === "USER") await expect(checkout).toBeVisible()
      else await expect(checkout).toHaveCount(0)
    })
  }
}

test("booking controls identify the cancellation target and preserve its workflow history", async ({
  page,
}) => {
  const state = sharedFixture()
  const booking = state.conversations![0]!.bookings!.find(
    ({ id }) => id === "seo",
  )!
  const createdAt = "2026-10-30T10:15:00Z"
  const workflow: Workflow = {
    ...sharedSeoWorkflow(),
    state: "AGREEMENT_PAYMENT_PENDING",
    approval: {
      quotationId: "seo-quote",
      amount: "125.00",
      currency: "PHP",
      approvedById: "client-1",
      approvedAt: createdAt,
    },
    agreement: {
      id: "seo-agreement",
      mandatory: false,
      status: "APPROVED",
      documentFileId: null,
      signedFileId: null,
    },
    payment: {
      id: "seo-payment",
      mandatory: true,
      amount: "125.00",
      currency: "PHP",
      status: "PENDING",
      proofFileId: null,
      reference: null,
    },
    files: [
      {
        id: "seo-file",
        name: "seo-brief.pdf",
        size: 42,
        mimeType: "application/pdf",
        uploaderId: "client-1",
        createdAt,
      },
    ],
    events: [
      {
        id: "file-event",
        type: "FILE_SUBMITTED",
        summary: "File shared",
        entityId: "seo-file",
        createdAt,
        actor: null,
      },
      {
        id: "agreement-event",
        type: "AGREEMENT_CONFIRMED",
        summary: "Agreement confirmed",
        entityId: "seo-agreement",
        createdAt,
        actor: null,
      },
      {
        id: "payment-event",
        type: "PAYMENT_CREATED",
        summary: "Payment created",
        entityId: "seo-payment",
        createdAt,
        actor: null,
      },
    ],
  }
  booking.workflowState = "AGREEMENT_PAYMENT_PENDING"
  state.workflowOverrides.set("seo", workflow)
  await mock(page, state, "USER")
  await page.route("**/api/request-workflows/seo/actions", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      type: "CANCEL",
      note: "Scope changed.",
    })
    booking.status = "CANCELLED"
    booking.workflowState = "CANCELLED"
    workflow.state = "CANCELLED"
    workflow.version = 2
    workflow.events.push({
      id: "cancel-event",
      type: "WORKFLOW_CANCELLED",
      summary: "Workflow cancelled. Scope changed.",
      entityId: null,
      createdAt: "2026-10-30T10:30:00Z",
      actor: null,
    })
    await route.fulfill({ json: workflow })
    emit()
  })
  await page.goto("/messages?request=shared-design")
  const chat = page.getByRole("region", { name: "Request conversation" })
  const openInfo = () =>
    chat.getByRole("button", { name: "Show conversation information" }).click()
  await openInfo()
  await expect(chat.getByText("Booking controls", { exact: true })).toBeHidden()
  await chat.getByRole("tab", { name: "Booked services" }).click()
  await chat.getByRole("button", { name: /SEO SR-102/ }).click()
  await chat.getByRole("tab", { name: "Conversation info" }).click()
  await chat.getByRole("link", { name: "Payment", exact: false }).click()
  const log = chat.getByRole("log", { name: "Conversation messages" })
  await expect(
    log.getByText("Payment requirement", { exact: true }),
  ).toBeVisible()
  await openInfo()
  await chat.getByRole("tab", { name: "Booked services" }).click()
  await chat.getByText("Booking controls", { exact: true }).click()
  await chat.getByLabel("Cancellation reason").fill("Scope changed.")
  await chat.getByRole("checkbox", { name: "Cancel SEO (SR-102)." }).check()
  await chat
    .getByRole("button", { name: "Cancel booking", exact: true })
    .click()
  await expect(chat.getByRole("button", { name: /SEO SR-102/ })).toHaveCount(0)
  await chat.getByRole("button", { name: "Show messages" }).click()
  await expect(
    log.getByText("Workflow cancelled. Scope changed."),
  ).toBeVisible()
  await expect(
    log.getByRole("button", { name: "Download seo-brief.pdf" }),
  ).toBeVisible()
  await expect(
    chat.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeEditable()
})

for (const bookingEndsDuringPick of [false, true]) {
  test(
    bookingEndsDuringPick
      ? "ending a booking while the picker is open cannot move the upload"
      : "a file draft stays attached to the booking it was picked for",
    async ({ page }) => {
      const state = sharedFixture()
      await mock(page, state, "USER")
      const uploads: string[] = []
      await page.route("**/api/request-workflows/*/files", (route) => {
        uploads.push(new URL(route.request().url()).pathname)
        return route.fulfill({ json: { file: { id: "uploaded-brief" } } })
      })
      await page.goto("/messages?request=shared-design")
      const chat = page.getByRole("region", { name: "Request conversation" })
      const openBookings = async () => {
        await chat
          .getByRole("button", { name: "Show conversation information" })
          .click()
        await chat.getByRole("tab", { name: "Booked services" }).click()
      }
      await chat
        .getByRole("button", { name: "Open attachment options" })
        .click()
      await page.getByRole("menuitem", { name: "Attach file" }).click()
      await chat.getByRole("radio", { name: "Website SR-101" }).check()
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        chat.getByRole("button", { name: "Continue", exact: true }).click(),
      ])
      if (bookingEndsDuringPick) {
        const booking = state.conversations![0]!.bookings![0]!
        booking.status = "CANCELLED"
        booking.workflowState = "CANCELLED"
        await openBookings()
        await expect(
          chat.getByRole("button", { name: /SEO SR-102/ }),
        ).toHaveAttribute("aria-pressed", "true")
        await chat.getByRole("button", { name: "Show messages" }).click()
      }
      await chooser.setFiles({
        name: "website-brief.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Website brief"),
      })
      const sendFile = chat.getByRole("button", {
        name: "Send file",
        exact: true,
      })
      if (bookingEndsDuringPick) {
        await expect(
          chat.getByText(/For Website \(SR-101\).*This booking has ended/),
        ).toBeVisible()
        await expect(sendFile).toBeDisabled()
        expect(uploads).toHaveLength(0)
        return
      }
      await expect(sendFile).toBeEnabled()
      await openBookings()
      await chat.getByRole("button", { name: /SEO SR-102/ }).click()
      await chat.getByRole("button", { name: "Show messages" }).click()
      await expect(sendFile).toBeDisabled()
      expect(uploads).toHaveLength(0)
      await openBookings()
      await chat.getByRole("button", { name: /Website SR-101/ }).click()
      await chat.getByRole("button", { name: "Show messages" }).click()
      await sendFile.click()
      await expect
        .poll(() => uploads)
        .toEqual(["/api/request-workflows/website/files"])
    },
  )
}

test("quotation prompts for an approver only when the selected service requires one", async ({
  page,
}) => {
  const state = sharedFixture()
  const workflow = sharedSeoWorkflow()
  workflow.permissions = {
    ...workflow.permissions,
    isClient: false,
    manage: true,
  }
  workflow.quotationApprovalRequired = true
  workflow.internal = {
    staff: [],
    approvers: [{ id: "finance-admin", fullName: "Finance Admin" }],
    quotationApproverId: null,
    paymentVerifierId: "inactive-legacy-verifier",
    events: [],
  }
  state.workflowOverrides.set("seo", workflow)
  await mock(page, state, "STAFF")
  await page.route("**/api/request-workflows/seo/actions", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      type: "ASSIGN_APPROVERS",
      quotationApproverId: "finance-admin",
    })
    expect(route.request().postDataJSON()).not.toHaveProperty(
      "paymentVerifierId",
    )
    workflow.internal!.quotationApproverId = "finance-admin"
    workflow.version++
    return route.fulfill({ json: workflow })
  })
  await page.goto("/messages?request=shared-design")
  const chat = page.getByRole("region", { name: "Request conversation" })
  await chat.getByRole("button", { name: "Open request actions" }).click()
  await page.getByRole("menuitem", { name: "Create quotation" }).click()
  await chat.getByRole("radio", { name: "SEO SR-102" }).check()
  await chat.getByRole("button", { name: "Continue", exact: true }).click()
  const assignment = chat.getByRole("region", {
    name: "Assign a quotation approver",
  })
  await assignment.getByRole("combobox").selectOption("finance-admin")
  await chat.getByRole("button", { name: "Assign and continue" }).click()
  await expect(
    chat.getByText("Prepare quotation", { exact: true }),
  ).toBeVisible()
  await expect(assignment).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`Service Operations reuses the continuous department thread at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = sharedFixture()
    await mock(page, state, "STAFF")
    await page.goto("/messages?scope=service")
    await expect(
      page.getByRole("heading", { name: "Service Messages", exact: true }),
    ).toBeVisible()
    const rail = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    await expect(
      rail.locator('[data-conversation-id="shared-design"]'),
    ).toHaveCount(1)
    const link = rail
      .locator('[data-conversation-id="shared-design"]')
      .getByRole("link")
    await expect(link).toHaveAttribute(
      "href",
      "/messages?scope=service&request=shared-design",
    )
    await expect(
      rail.getByRole("link", { name: "Back to dashboard", exact: true }),
    ).toHaveAttribute("href", "/request-inbox/overview")
    await link.click()
    await page.waitForURL(threadHref)
    await expect(
      page.getByRole("region", { name: "Request conversation" }),
    ).toBeVisible()
    await expect(await showBookingInfo(page)).toContainText("SR-101")
    await page.goto("/messages?scope=service&request=shared-design")
    await expect(
      page.getByRole("region", { name: "Request conversation" }),
    ).toBeVisible()
    await expect(page.locator("#app-sidebar")).toHaveCount(0)
    const dashboardBack = page.getByRole("link", {
      name: "Back to dashboard",
      exact: true,
    })
    if (width === 390) {
      await expect(rail).toBeHidden()
      const conversationsBack = page.getByRole("link", {
        name: "All conversations",
        exact: true,
      })
      await expect(conversationsBack).toHaveAttribute(
        "href",
        "/messages?scope=service",
      )
      await conversationsBack.click()
      await expect(page).toHaveURL("/messages?scope=service")
      await expect(rail).toBeVisible()
    }
    await expect(dashboardBack).toBeVisible()
    await expect(dashboardBack).toHaveAttribute(
      "href",
      /^\/module(?:\/service-operations)?$/,
    )
    await expect(
      page.getByRole("button", { name: "Open navigation menu" }),
    ).toHaveCount(0)
  })
}

test("client service links select Service in the shared Messages inbox", async ({
  page,
}) => {
  await mock(page, sharedFixture(), "USER")
  await page.goto("/messages?scope=service&request=shared-design")
  await expect(
    page.getByRole("button", { name: "Service chats", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(
    page.getByRole("heading", { name: "Messages", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Request conversation" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Service Messages", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Archived conversations", exact: true }),
  ).toBeVisible()
})

test("department-head chat loads and polls each booking workflow once", async ({
  page,
}) => {
  const state = sharedFixture()
  await page.clock.install()
  await mock(page, state, "STAFF")
  const reads = new Map<string, number>()
  await page.route("**/api/request-workflows/*", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1)!
    if (state.conversations![0]!.bookings!.some((booking) => booking.id === id))
      reads.set(id, (reads.get(id) ?? 0) + 1)
    await route.fallback()
  })
  await page.goto("/messages?request=shared-design")
  const bookingIds = state.conversations![0]!.bookings!.map(
    (booking) => booking.id,
  )
  await expect
    .poll(() => bookingIds.map((id) => reads.get(id)))
    .toEqual([1, 1, 1])
  await expect(await showBookingInfo(page)).toContainText("SR-101")
  await page.clock.fastForward(16_000)
  await expect
    .poll(() => bookingIds.map((id) => reads.get(id)))
    .toEqual([2, 2, 2])
  await expect(
    page.getByText("Couldn't load workflow", { exact: true }),
  ).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`client sees the latest uploaded specialist profile at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await mock(page, stateFixture(), "USER")
    let profileBio = "My latest published biography."
    const imageSizingWarnings: string[] = []
    page.on("console", (message) => {
      if (
        message.type() === "warning" &&
        message.text().includes("has either width or height modified")
      )
        imageSizingWarnings.push(message.text())
    })
    const portraitImage = await page.screenshot({
      clip: { x: 0, y: 0, width: 20, height: 60 },
    })
    const imageUrl =
      "https://profile-test.supabase.co/storage/v1/object/public/service-images/profile.png"
    await page.route("https://profile-test.supabase.co/**", (route) =>
      route.fulfill({
        contentType: "image/png",
        body: portraitImage,
      }),
    )
    await page.route(
      "**/api/services/web/specialists/specialist-1",
      (route) => {
        return route.fulfill({
          json: {
            specialist: {
              id: "specialist-1",
              fullName: "Dani Updated",
              position: "Senior designer",
              department: { id: "design", name: "Design" },
              imageUrl,
              bannerUrl: imageUrl,
              bio: profileBio,
              specialties: ["Accessible design"],
              socialLinks: [
                { platform: "LinkedIn", url: "https://linkedin.com/in/dani" },
              ],
              projects: [
                {
                  id: "portfolio-1",
                  title: "Published website",
                  summary: "A responsive client website.",
                  contribution: "Design and development",
                  thumbnailUrl: imageUrl,
                  projectUrl: "https://example.com/work",
                },
              ],
            },
          },
        })
      },
    )
    await page.route("**/api/request-conversations/booking-1", (route) =>
      route.fulfill({
        json: {
          archived: false,
          selectedBookingId: "booking-1",
          conversation: {
            id: "booking-1",
            status: "ACTIVE",
            department: { id: "design", name: "Design" },
            head: {
              id: "head-1",
              fullName: "Dani Head",
              specialistId: "specialist-1",
              imageUrl,
            },
            bookings: [
              {
                id: "booking-1",
                title: "Website request",
                referenceNumber: "SR-20261030-001",
                status: "UNDER_REVIEW",
                packageName: "Business Website",
                serviceName: "Website Development",
                workflowState: "CONSULTATION",
                previousWorkflowState: null,
                createdAt: "2026-10-30T08:00:00Z",
                updatedAt: "2026-10-30T08:00:00Z",
              },
            ],
            bookingCount: 1,
          },
          canSend: true,
          messages: [],
          nextCursor: null,
        },
      }),
    )
    await page.goto("/messages?request=booking-1", {
      waitUntil: "domcontentloaded",
    })
    const openProfile = page.getByRole("button", {
      name: /View Dani Head.s profile/,
    })
    await expect(openProfile).toBeEnabled({ timeout: 30000 })
    await expect(
      page
        .getByRole("region", { name: "Request conversation" })
        .locator("header img"),
    ).toHaveAttribute("src", imageUrl)
    await expect
      .poll(() =>
        page
          .getByRole("region", { name: "Request conversation" })
          .locator("header img")
          .evaluate((image) => {
            const bounds = image.getBoundingClientRect()
            return Math.abs(bounds.width - bounds.height)
          }),
      )
      .toBeLessThan(1)
    if (width > 767)
      await expect(
        page
          .getByRole("navigation", { name: "Conversations", exact: true })
          .locator("img")
          .first(),
      ).toHaveAttribute("src", imageUrl)
    await openProfile.click()
    const dialog = page.getByRole("dialog", {
      name: "Specialist profile",
      exact: true,
    })
    await expect(
      dialog.getByRole("heading", { name: "Dani Updated", exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByText("My latest published biography."),
    ).toBeVisible()
    await expect(
      dialog.getByText("Accessible design", { exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByRole("link", { name: /Open LinkedIn/ }),
    ).toHaveAttribute("href", "https://linkedin.com/in/dani")
    await expect(dialog.locator(`img[src="${imageUrl}"]`).first()).toBeVisible()
    await expect
      .poll(() =>
        dialog
          .locator(`img[src="${imageUrl}"]`)
          .first()
          .evaluate((image) => (image as HTMLImageElement).complete),
      )
      .toBe(true)
    expect(imageSizingWarnings).toEqual([])
    await dialog
      .getByRole("button", {
        name: "View project: Published website",
        exact: true,
      })
      .click()
    await expect(
      dialog.getByRole("heading", { name: "Published website", exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByText("Design and development", { exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByRole("img", { name: "Published website", exact: true }),
    ).toBeVisible()
    expect(imageSizingWarnings).toEqual([])
    await dialog
      .getByRole("button", { name: "Close specialist profile" })
      .click()
    await expect(dialog).not.toBeVisible()
    profileBio = "An updated biography after reopening."
    await openProfile.click()
    await expect(
      dialog.getByText("An updated biography after reopening."),
    ).toBeVisible()
    await expect
      .poll(() =>
        dialog.evaluate((element) => element.scrollWidth - element.clientWidth),
      )
      .toBeLessThanOrEqual(0)
  })
}

for (const width of [1440, 390]) {
  test(`sidebar opens the conversation list at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = stateFixture()
    await mock(page, state, "USER")
    await page.goto("/dashboard")
    await expect(
      page
        .locator("[data-portal-topbar]")
        .getByRole("button", { name: /^Messages/ }),
    ).toBeVisible()
    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    await page.getByRole("link", { name: "Chats", exact: true }).click()
    await expect(page).toHaveURL(/\/messages$/)
    const conversations = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    await expect(page.locator("#app-sidebar")).toHaveCount(0)
    await expect(conversations).toHaveCSS(
      "position",
      width === 390 ? "static" : "fixed",
    )
    await conversations
      .getByRole("link", { name: /Dani Head, Design:/ })
      .click()
    await expect(page).toHaveURL(/\/messages\?request=booking-1$/)
    await expect(page.getByLabel("Message", { exact: true })).toBeEnabled()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    if (width === 390) {
      await expect(conversations).not.toBeVisible()
      await page.getByRole("link", { name: "All conversations" }).click()
      await expect(conversations).toBeVisible()
      await expect(page).toHaveURL(/\/messages$/)
    }
    await conversations.getByRole("link", { name: "Back to dashboard" }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.locator("#app-sidebar")).toHaveCount(1)
  })
}

test("messages page handles an empty inbox and a failed conversation list", async ({
  page,
}) => {
  const state = stateFixture(false)
  state.listError = true
  await mock(page, state, "USER")
  await page.goto("/messages")
  const failure = page
    .getByRole("navigation", { name: "Conversations" })
    .getByRole("alert")
  await expect(failure).toContainText("Couldn't load conversations.")
  state.listError = false
  await failure.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByRole("heading", { name: "No conversations yet" }),
  ).toBeVisible()
  state.accepted = true
  await page.reload()
  await expect(
    page.getByRole("navigation", { name: "Conversations" }).getByRole("link", {
      name: /Dani Head, Design:/,
    }),
  ).toHaveCount(1)
})

test("malformed request deep links return to the inbox without fetching a thread", async ({
  page,
}) => {
  await mock(page, stateFixture(), "USER")
  const threadReads: string[] = []
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname
    if (/^\/api\/request-conversations\/[^/]+$/.test(pathname))
      threadReads.push(pathname)
  })

  await page.goto("/messages?request=invalid%20id")

  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await expect(
    nav.getByRole("link", { name: /Dani Head, Design:/ }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Request conversation", exact: true }),
  ).toHaveCount(0)
  expect(threadReads).toEqual([])
})

for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(`${role} without client requests can open internal Messages`, async ({
    page,
  }) => {
    const state = stateFixture()
    state.conversations = []
    await mock(page, state, role, false)
    let internalReads = 0
    await page.route("**/api/internal-conversations**", (route) => {
      expect(route.request().headers().authorization).toBe(
        "Bearer conversation-session",
      )
      expect(route.request().method()).toBe("GET")
      if (new URL(route.request().url()).pathname.endsWith("/contacts"))
        return route.fulfill({ json: [] })
      internalReads++
      return route.fulfill({
        json: { conversations: [], nextCursor: null, unreadCount: 0 },
      })
    })
    await page.goto("/messages")
    await expect(page).toHaveURL(/\/messages$/)
    await page.goto("/messages?mode=internal")
    await expect(
      page
        .getByRole("navigation", { name: "Conversations", exact: true })
        .getByText("Internal chats", { exact: true }),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/messages\?mode=internal$/)
    await expect.poll(() => internalReads).toBeGreaterThan(0)
    await expect(
      page
        .getByRole("navigation", { name: "Conversations", exact: true })
        .getByRole("link", { name: "Back to client chats", exact: true }),
    ).toHaveCount(0)
  })
}

test("a client keeps the waiting state while no live stream exists yet", async ({
  page,
}) => {
  const state = stateFixture(false)
  await mock(page, state, "USER")
  let streamAttempts = 0
  await page.route("**/api/request-conversations/*/events", (route) => {
    streamAttempts++
    return route.fulfill({
      status: 404,
      json: { error: "Conversation not found" },
    })
  })
  await openMessages(page, "USER")
  const waiting = page.getByText(/Messaging opens when a department head/)
  await expect(waiting).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Show conversation information" }),
  ).toHaveCount(0)
  // The stream retries quietly instead of reporting lost access.
  await expect.poll(() => streamAttempts).toBeGreaterThan(1)
  await expect(waiting).toBeVisible()
  await expect(page.getByText("Conversation not found")).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`acceptance opens a two-way conversation at ${width}px`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = stateFixture(false)
    await mock(page, state, "STAFF")
    const client = await context.newPage()
    await client.setViewportSize({ width, height: 920 })
    await mock(client, state, "USER")
    await openMessages(client, "USER")
    await expect(
      client.getByText(/Messaging opens when a department head/),
    ).toBeVisible()
    await openBooking(page, "STAFF")
    await page
      .getByRole("button", { name: "Accept request", exact: true })
      .click()
    await page
      .getByRole("link", { name: "Open request workspace", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?request=booking-1$/)
    const headChat = page.getByRole("region", { name: "Request conversation" })
    const clientChat = client.getByRole("region", {
      name: "Request conversation",
    })
    await expect(headChat.getByLabel("Message", { exact: true })).toBeEnabled()
    await expect(
      clientChat.getByLabel("Message", { exact: true }),
    ).toBeEnabled()
    const text =
      "Hello Mara!\nPlease send your brand guide. <script>alert('test')</script>"
    await headChat.getByLabel("Message", { exact: true }).fill(text)
    await headChat
      .getByRole("button", { name: "Send message", exact: true })
      .click()
    await expect(clientChat.getByText(text, { exact: true })).toBeVisible()
    await clientChat
      .getByLabel("Message", { exact: true })
      .fill("Thanks, Dani. I’ll share the details here.")
    await clientChat
      .getByRole("button", { name: "Send message", exact: true })
      .click()
    await expect(
      headChat.getByText("Thanks, Dani. I’ll share the details here."),
    ).toBeVisible()
    expect(state.messages).toHaveLength(2)
    if (width === 1440)
      await expect(
        page.getByRole("navigation", { name: "Conversations" }),
      ).toContainText("Thanks, Dani. I’ll share the details here.")
    await headChat.scrollIntoViewIfNeeded()
    await page.screenshot({
      path: `test-results/request-messaging-${width}.png`,
      fullPage: true,
    })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await client.close()
  })
}

test("failed sends retain the draft and retry the same message without duplication", async ({
  page,
}) => {
  const state = stateFixture()
  state.failAfterSave = true
  state.offline = true
  await mock(page, state, "USER")
  await openMessages(page, "USER")
  const chat = page.getByRole("region", { name: "Request conversation" })
  await chat
    .getByLabel("Message", { exact: true })
    .fill("Keep this draft if the connection fails.")
  await chat.getByRole("button", { name: "Send message", exact: true }).click()
  await expect(
    page.getByText("Connection interrupted. Try again.", { exact: true }),
  ).toBeVisible()
  await expect(chat.getByRole("alert")).toHaveCount(0)
  await expect(chat.getByLabel("Message", { exact: true })).toHaveValue(
    "Keep this draft if the connection fails.",
  )
  await chat.getByRole("button", { name: "Send message", exact: true }).click()
  await expect(chat.getByLabel("Message", { exact: true })).toHaveValue("")
  expect(state.ids).toHaveLength(2)
  expect(state.ids[0]).toBe(state.ids[1])
  expect(state.messages).toHaveLength(1)
  await expect(chat.getByRole("article")).toHaveCount(1)
})

for (const width of [1440, 390]) {
  test(`staff edit and unsend their message with client synchronization at ${width}px`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = stateFixture()
    const message: RequestMessage = {
      id: "editable-1",
      body: "Original message",
      clientMessageId: "original-id",
      editedAt: null,
      deletedAt: null,
      purgeAt: null,
      sender: { id: "head-1", fullName: "Dani Head" },
      createdAt: new Date().toISOString(),
    }
    state.messages = [message]
    await mock(page, state, "STAFF")
    let fail = true
    const mutations: string[] = []
    await page.route(
      "**/api/request-conversations/booking-1/messages/editable-1",
      (route) => {
        const method = route.request().method()
        expect(route.request().headers().authorization).toBe(
          "Bearer conversation-session",
        )
        expect(["PATCH", "DELETE"]).toContain(method)
        mutations.push(method)
        if (fail)
          return route.fulfill({
            status: 503,
            json: { error: "Message update unavailable. Try again." },
          })
        if (method === "PATCH") {
          message.body = (
            route.request().postDataJSON() as { body: string }
          ).body
          message.editedAt = new Date().toISOString()
        } else {
          message.body = null
          message.deletedAt = new Date().toISOString()
          message.purgeAt = new Date(Date.now() + 30 * 86400000).toISOString()
        }
        emit()
        return route.fulfill({ json: { message } })
      },
    )
    const client = await context.newPage()
    await client.setViewportSize({ width, height: 920 })
    await mock(client, state, "USER")
    await openMessages(client, "USER")
    await page.goto("/messages?request=booking-1")
    const chat = page.getByRole("region", { name: "Request conversation" })
    const clientChat = client.getByRole("region", {
      name: "Request conversation",
    })
    await expect(
      clientChat.getByRole("button", { name: /Actions for your message/ }),
    ).toHaveCount(0)
    const menu = chat.getByRole("button", { name: /Actions for your message/ })
    const bubble = chat.getByText("Original message", { exact: true })
    await expect(bubble).toBeVisible()
    await expect(menu).toBeVisible()
    const bubbleBounds = (await bubble.boundingBox())!
    const menuBounds = (await menu.boundingBox())!
    const menuCenterY = menuBounds.y + menuBounds.height / 2
    expect(menuBounds.x + menuBounds.width).toBeLessThan(bubbleBounds.x)
    expect(menuCenterY).toBeGreaterThan(bubbleBounds.y)
    expect(menuCenterY).toBeLessThan(bubbleBounds.y + bubbleBounds.height)
    await menu.click()
    await page
      .getByRole("menuitem", { name: "Edit message", exact: true })
      .click()
    await chat
      .getByLabel("Edit message", { exact: true })
      .fill("Corrected message")
    await chat
      .getByRole("button", { name: "Save message", exact: true })
      .click()
    const failureToast = page.getByRole("group", { name: "Message not saved" })
    await expect(failureToast).toBeVisible()
    await expect(failureToast).toHaveAccessibleDescription(
      "Message update unavailable. Try again.",
    )
    await expect(chat.getByRole("alert")).toHaveCount(0)
    await expect(chat.getByLabel("Edit message", { exact: true })).toHaveValue(
      "Corrected message",
    )
    fail = false
    await chat
      .getByRole("button", { name: "Save message", exact: true })
      .click()
    await expect(
      clientChat.getByText("Corrected message", { exact: true }),
    ).toBeVisible()
    await expect(chat.getByLabel("Edit message", { exact: true })).toHaveCount(
      0,
    )
    await menu.click()
    await page
      .getByRole("menuitem", { name: "Unsend message", exact: true })
      .click()
    const confirmation = page.getByRole("dialog")
    await confirmation
      .getByRole("button", { name: "Cancel", exact: true })
      .click()
    expect(mutations).toEqual(["PATCH", "PATCH"])
    await menu.click()
    await page
      .getByRole("menuitem", { name: "Unsend message", exact: true })
      .click()
    await confirmation
      .getByRole("button", { name: "Unsend message", exact: true })
      .click()
    await expect(
      clientChat.getByText("This message was deleted", { exact: true }),
    ).toBeVisible()
    await expect(
      chat.getByText("This message was deleted", { exact: true }),
    ).toBeVisible()
    await expect(menu).toHaveCount(0)
    expect(mutations).toEqual(["PATCH", "PATCH", "DELETE"])
    expect(state.messages).toHaveLength(1)
    await client.close()
  })
}

test("message actions and the inline editor use the dark theme", async ({
  page,
}) => {
  const state = stateFixture()
  state.messages = [
    {
      id: "editable-1",
      clientMessageId: "original-id",
      body: "Original message",
      editedAt: null,
      deletedAt: null,
      purgeAt: null,
      sender: { id: "head-1", fullName: "Dani Head" },
      createdAt: new Date().toISOString(),
    },
  ]
  await mock(page, state, "STAFF")
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: { ...defaultPreferences, appearance: "dark" },
        sessions: [],
      },
    }),
  )
  await page.goto("/messages?request=booking-1")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  const chat = page.getByRole("region", { name: "Request conversation" })
  await chat.getByRole("button", { name: /Actions for your message/ }).click()
  const menu = page.getByRole("menu")
  const elevatedSurface = "rgb(32, 42, 59)"
  await expect(menu).toHaveCSS("background-color", elevatedSurface)
  await expect(menu.locator("polygon")).toHaveCSS("fill", elevatedSurface)
  await menu.getByRole("menuitem", { name: "Edit message" }).click()
  const editor = chat.getByRole("textbox", { name: "Edit message" })
  await expect(editor).toHaveValue("Original message")
  await expect(editor).toHaveCSS("background-color", elevatedSurface)
  await expect(editor).toHaveCSS("color", "rgb(237, 243, 255)")
})

test("service replies quote an earlier message and preserve the draft when canceled", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = stateFixture()
  state.messages = Array.from({ length: 51 }, (_, index) => ({
    id: `earlier-${index}`,
    clientMessageId: `earlier-${index}`,
    body: `Earlier message ${index}`,
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
    createdAt: new Date(Date.UTC(2026, 9, 30, 8, index)).toISOString(),
    sender: { id: "head-1", fullName: "Dani Head" },
  }))
  const original = state.messages[0]!
  state.messages.at(-1)!.replyTo = original
  await mock(page, state, "USER")
  await openMessages(page, "USER")
  const chat = page.getByRole("region", { name: "Request conversation" })
  const originalRow = chat.locator('[data-conversation-message-id="earlier-0"]')
  await expect(originalRow).toHaveCount(0)
  await chat
    .getByRole("button", { name: "Jump to original message from Dani Head" })
    .click()
  await expect(originalRow).toBeInViewport()
  const messageField = chat.getByRole("textbox", {
    name: "Message",
    exact: true,
  })
  const reply = async () => {
    await originalRow
      .getByRole("button", { name: /Actions for message from Dani Head/ })
      .click()
    await page.getByRole("menuitem", { name: "Reply", exact: true }).click()
    await expect(chat.getByText("Replying to Dani Head")).toBeVisible()
    await expect(messageField).toBeFocused()
  }
  await reply()
  await messageField.fill("We can start tomorrow.")
  await chat.getByRole("button", { name: "Cancel reply" }).click()
  await expect(chat.getByText("Replying to Dani Head")).toHaveCount(0)
  await expect(messageField).toHaveValue("We can start tomorrow.")
  await reply()
  await messageField.press("Enter")
  const sent = chat
    .getByRole("article")
    .filter({ hasText: "We can start tomorrow." })
  await expect(
    sent.getByRole("button", {
      name: "Jump to original message from Dani Head",
    }),
  ).toBeVisible()
  await expect(chat.getByText("Replying to Dani Head")).toHaveCount(0)
  expect(state.messages.at(-1)?.replyTo?.id).toBe(original.id)
})

test("reconnection recovers history, loads earlier messages and clears revoked conversations", async ({
  page,
}) => {
  const state = stateFixture()
  state.messageHistoryVersion = 0
  state.messages = Array.from({ length: 52 }, (_, index) => ({
    id: `old-${index}`,
    clientMessageId: `old-${index}`,
    body: `Earlier message ${index}`,
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
    createdAt: new Date(Date.UTC(2026, 9, 30, 8, index)).toISOString(),
    sender: { id: "head-1", fullName: "Dani Head" },
  }))
  await mock(page, state, "USER")
  let olderRefreshes = 0
  let threadRefreshes = 0
  await page.route(
    "**/api/request-conversations/booking-1/messages**",
    (route) => {
      olderRefreshes++
      return route.fallback()
    },
  )
  await page.route("**/api/request-conversations/booking-1", (route) => {
    if (route.request().method() === "GET") threadRefreshes++
    return route.fallback()
  })
  const readMarkers: string[] = []
  await page.route("**/api/request-conversations/booking-1/read", (route) => {
    const { messageId } = route.request().postDataJSON() as {
      messageId: string
    }
    readMarkers.push(messageId)
    return route.fulfill({
      json: { unreadCount: 0, conversationUnreadCount: 0 },
    })
  })
  await openMessages(page, "USER")
  const chat = page.getByRole("region", { name: "Request conversation" })
  const log = chat.getByRole("log")
  await expect(chat.getByRole("article")).toHaveCount(50)
  await expect.poll(() => readMarkers).toEqual(["old-51"])
  await chat.getByRole("button", { name: "Load earlier messages" }).click()
  await expect(chat.getByRole("article")).toHaveCount(52)
  const previousRefreshes = threadRefreshes
  emit("messages-changed")
  await expect.poll(() => threadRefreshes).toBeGreaterThan(previousRefreshes)
  expect(olderRefreshes).toBe(0)
  await log.evaluate((element) => {
    element.scrollTop = 0
    element.dispatchEvent(new Event("scroll"))
  })
  state.messages[0] = {
    ...state.messages[0]!,
    body: null,
    deletedAt: new Date().toISOString(),
    purgeAt: new Date(Date.now() + 86_400_000).toISOString(),
  }
  state.messageHistoryVersion++
  state.offline = true
  for (const response of connections) response.end()
  state.messages.push({
    id: "missed",
    clientMessageId: "missed",
    body: "Reply sent while you were disconnected",
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
    createdAt: new Date().toISOString(),
    sender: { id: "head-1", fullName: "Dani Head" },
  })
  state.offline = false
  const reply = chat.getByText("Reply sent while you were disconnected")
  await expect(reply).toBeAttached()
  await expect(reply).not.toBeInViewport()
  await expect(
    chat.getByText("Earlier message 0", { exact: true }),
  ).toHaveCount(0)
  await expect(
    chat.getByText("This message was deleted", { exact: true }),
  ).toBeAttached()
  expect(olderRefreshes).toBeGreaterThan(0)
  expect(readMarkers).toEqual(["old-51"])
  await log.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await expect.poll(() => readMarkers).toEqual(["old-51", "missed"])
  await expect(chat.getByRole("article")).toHaveCount(53)
  emit("access-revoked")
  await expect(
    page.getByText("You no longer have access to this conversation.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(chat.getByRole("alert")).toHaveCount(0)
  await expect(chat.getByRole("article")).toHaveCount(0)
  await expect(chat.getByLabel("Message", { exact: true })).toHaveCount(0)
})

function groupedFixture() {
  const state = stateFixture()
  const conversation = (
    id: string,
    service: string,
    reference: string,
    unreadCount: number,
    updatedAt: string,
  ): ConversationSummary => {
    const message: RequestMessage = {
      id: `message-${id}`,
      clientMessageId: `message-${id}`,
      body: `${service} discussion for ${reference}`,
      createdAt: updatedAt,
      editedAt: null,
      deletedAt: null,
      purgeAt: null,
      sender: { id: "head-1", fullName: "Dani Head" },
    }
    state.threadMessages.set(id, [message])
    return {
      id,
      status: "UNDER_REVIEW",
      title: `${service} request`,
      referenceNumber: reference,
      updatedAt,
      service: { name: service },
      client: { id: "client-1", fullName: "Mara Client" },
      acceptedDepartment: {
        id: "design",
        name: "Design",
        head: { id: "head-1", fullName: "Dani Head" },
      },
      lastMessage: message,
      unreadCount,
    }
  }
  state.conversations = [
    conversation("website", "Website", "SR-101", 2, "2026-10-30T10:00:00Z"),
    conversation("seo", "SEO", "SR-102", 3, "2026-10-30T09:00:00Z"),
    conversation("repeat", "Website", "SR-103", 0, "2026-10-30T08:00:00Z"),
  ]
  return state
}

function sharedFixture() {
  const state = groupedFixture()
  const rows = state.conversations!
  const first = rows[0]!
  const bookings = rows.map((row, index) => ({
    id: row.id,
    title: row.title,
    referenceNumber: row.referenceNumber,
    status: "UNDER_REVIEW" as const,
    packageName: null,
    serviceName: row.service.name,
    workflowState:
      index === 1 ? ("QUOTATION_PENDING" as const) : ("CONSULTATION" as const),
    previousWorkflowState: null,
    createdAt: row.updatedAt,
    updatedAt: row.updatedAt,
  }))
  const general: RequestMessage = {
    ...first.lastMessage!,
    id: "general-message",
    clientMessageId: "general-message",
    body: "Let us discuss all our services here.",
    booking: null,
  }
  state.conversations = [
    {
      ...first,
      id: "shared-design",
      status: "ACTIVE",
      title: "3 booked services",
      referenceNumber: null,
      bookings,
      lastMessage: general,
      unreadCount: 5,
    },
  ]
  state.threadMessages.set("shared-design", [
    general,
    ...rows.map((row) => ({
      ...row.lastMessage!,
      booking: {
        id: row.id,
        title: row.title,
        referenceNumber: row.referenceNumber,
        serviceName: row.service.name,
      },
    })),
  ])
  return state
}

for (const role of ["STAFF", "USER"] as const) {
  test(`meeting cards align with the sender for ${role}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 920 })
    const now = Date.now()
    const state = sharedFixture()
    state.meetings.set("shared-design", [
      {
        id: "aligned-meeting",
        senderId: "head-1",
        conversationId: "shared-design",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 88_200_000).toISOString(),
        location: "Office",
        notes: "Planning",
        status: "SCHEDULED",
        version: 0,
        proposedStartsAt: null,
        rescheduleNote: null,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        bookings: [],
      },
    ])
    await mock(page, state, role)
    await page.goto("/messages?request=shared-design")
    const log = page.getByRole("log", { name: "Conversation messages" })
    const row = log.locator(
      '[data-conversation-message-id="meeting-aligned-meeting"]',
    )
    const card = row.locator("section")
    await expect(card).toBeVisible()
    const [messageBox, cardBox] = await Promise.all([
      log
        .getByText("Let us discuss all our services here.", { exact: true })
        .boundingBox(),
      card.boundingBox(),
    ])
    expect(messageBox).not.toBeNull()
    expect(cardBox).not.toBeNull()
    if (role === "STAFF") {
      expect(cardBox!.x + cardBox!.width).toBeCloseTo(
        messageBox!.x + messageBox!.width,
        0,
      )
    } else {
      await expect(row.getByText("DH", { exact: true })).toBeVisible()
      expect(cardBox!.x).toBeCloseTo(messageBox!.x, 0)
    }
  })
}

for (const width of [1440, 390]) {
  test(`head schedules consultation meetings independently of booking stage at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    for (const booking of state.conversations![0]!.bookings!)
      booking.workflowState = "AGREEMENT_PAYMENT_PENDING"
    await mock(page, state, "STAFF")
    const posts: { bookingIds: string[]; clientActionId: string }[] = []
    let failAfterSave = true
    await page.route(
      "**/api/request-conversations/shared-design/meetings",
      async (route) => {
        const input = route.request().postDataJSON() as {
          startsAt: string
          endsAt: string
          location: string
          notes: string
          bookingIds: string[]
          clientActionId: string
        }
        posts.push(input)
        let meetings = state.meetings.get("shared-design") ?? []
        let meeting = meetings.find((item) => item.id === input.clientActionId)
        if (!meeting) {
          meeting = {
            ...input,
            id: input.clientActionId,
            senderId: "head-1",
            conversationId: "shared-design",
            status: "SCHEDULED",
            version: 0,
            proposedStartsAt: null,
            rescheduleNote: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            bookings: input.bookingIds.map((id) => {
              const booking = state.conversations![0]!.bookings!.find(
                (item) => item.id === id,
              )!
              return {
                booking: {
                  id,
                  referenceNumber: booking.referenceNumber,
                  service: { name: booking.serviceName },
                },
              }
            }),
          }
          meetings = [...meetings, meeting]
          state.meetings.set("shared-design", meetings)
        }
        if (failAfterSave) {
          failAfterSave = false
          return route.fulfill({
            status: 503,
            json: { error: "Connection interrupted. Try again." },
          })
        }
        return route.fulfill({ status: 201, json: { meeting } })
      },
    )
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    await chat
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Keep this general message draft")
    const tomorrow = new Date(Date.now() + 86_400_000)
    const startsAt = new Date(
      tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60_000,
    )
      .toISOString()
      .slice(0, 16)
    for (const scope of ["general", "multiple"]) {
      await chat
        .getByRole("button", { name: "Open request actions", exact: true })
        .click()
      await page
        .getByRole("menuitem", {
          name: "Schedule consultation/meeting",
          exact: true,
        })
        .click()
      const sheet = chat.getByRole("region", {
        name: "Schedule consultation/meeting",
        exact: true,
      })
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(sheet).toBeVisible()
      const sheetBox = await sheet.boundingBox()
      const composerBox = await chat
        .getByRole("form", { name: "Send a message" })
        .boundingBox()
      const actionBox = await chat
        .getByRole("button", { name: "Open request actions", exact: true })
        .boundingBox()
      expect(sheetBox).not.toBeNull()
      expect(composerBox).not.toBeNull()
      expect(actionBox).not.toBeNull()
      expect(sheetBox!.height).toBeLessThanOrEqual(600)
      expect(sheetBox!.width).toBeLessThanOrEqual(560)
      expect(
        Math.abs(sheetBox!.x + 19 - (actionBox!.x + actionBox!.width / 2)),
      ).toBeLessThanOrEqual(1)
      expect(composerBox!.y - sheetBox!.y - sheetBox!.height).toBeCloseTo(8, 0)
      await chat
        .getByRole("textbox", { name: "Message", exact: true })
        .fill("Keep this general message draft")
      await expect(sheet).toContainText(
        "Arrange a consultation or meeting with the client.",
      )
      await expect(sheet.getByRole("radio")).toHaveCount(0)
      await expect(sheet.locator("input:checked")).toHaveCount(0)
      await expect(
        sheet.getByText("Booked services", { exact: false }),
      ).toHaveCount(0)
      await sheet
        .getByLabel("Meeting topic", { exact: true })
        .fill(
          scope === "general" ? "General catch-up" : "Website and SEO review",
        )
      await sheet.getByLabel("Date and time", { exact: true }).fill(startsAt)
      await sheet
        .getByLabel("Meeting link or location", { exact: true })
        .fill("https://meet.example.com/shared")
      if (scope === "general") {
        await sheet
          .getByRole("button", { name: "Send invitation", exact: true })
          .click()
        await expect(sheet.getByRole("alert")).toHaveText(
          "Connection interrupted. Try again.",
        )
      } else {
        await sheet.getByRole("checkbox", { name: "Website · SR-101" }).check()
        await sheet.getByRole("checkbox", { name: "SEO · SR-102" }).check()
        await page.screenshot({
          path: `test-results/meeting-schedule-${width}.png`,
          fullPage: true,
        })
      }
      await sheet
        .getByRole("button", { name: "Send invitation", exact: true })
        .click()
      await expect(sheet).toHaveCount(0)
      await expect(
        chat.getByRole("textbox", { name: "Message", exact: true }),
      ).toHaveValue("Keep this general message draft")
    }
    expect(posts.map((input) => input.bookingIds)).toEqual([
      [],
      [],
      ["seo", "website"],
    ])
    expect(posts[0]!.clientActionId).toBe(posts[1]!.clientActionId)
    expect(state.meetings.get("shared-design")).toHaveLength(2)
    await page.reload()
    const log = chat.getByRole("log", { name: "Conversation messages" })
    await expect(
      log.getByRole("heading", { name: "Consultation/meeting", exact: true }),
    ).toHaveCount(2)
    await expect(
      log.getByText("General catch-up", { exact: true }),
    ).toBeVisible()
    await expect(
      log.getByText("Website and SEO review", { exact: true }),
    ).toBeVisible()
    await expect(
      log.getByRole("link", { name: "Join meeting", exact: true }),
    ).toHaveCount(2)
    const meetingLocations = log.getByText("https://meet.example.com/shared", {
      exact: true,
    })
    await expect(meetingLocations).toHaveCount(2)
    for (const location of await meetingLocations.all())
      await expect(
        location
          .locator("..")
          .getByRole("button", { name: "Copy", exact: true }),
      ).toBeVisible()
    await expect(log.getByText("SR-101", { exact: true })).toBeVisible()
    await expect(log.getByText("SR-102", { exact: true })).toBeVisible()
    await expect(page).toHaveURL(/request=shared-design$/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  })

  test(`meeting completes automatically after its end at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const now = Date.now()
    await page.clock.install({ time: new Date(now) })
    const state = sharedFixture()
    state.meetings.set("shared-design", [
      {
        id: "elapsed-meeting",
        conversationId: "shared-design",
        startsAt: new Date(now - 60_000).toISOString(),
        endsAt: new Date(now + 60_000).toISOString(),
        location: "Office",
        notes: "Consultation",
        status: "SCHEDULED",
        version: 0,
        proposedStartsAt: null,
        rescheduleNote: null,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        bookings: [],
      },
    ])
    await mock(page, state, "STAFF")
    await page.goto("/messages?request=shared-design")
    const log = page.getByRole("log", { name: "Conversation messages" })
    await expect(log.getByText("Scheduled", { exact: true })).toBeVisible()
    await expect(
      log.getByRole("button", { name: "Mark complete" }),
    ).toHaveCount(0)
    await page.clock.fastForward(60_100)
    await expect(log.getByText("Completed", { exact: true })).toBeVisible()
    await expect(
      log.getByRole("button", { name: "Cancel meeting" }),
    ).toHaveCount(0)
  })

  test(`head reschedules a meeting in a modal at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    const now = Date.now()
    const meeting: ConversationMeeting = {
      id: "modal-meeting",
      conversationId: "shared-design",
      startsAt: new Date(now + 86_400_000).toISOString(),
      endsAt: new Date(now + 88_200_000).toISOString(),
      location: "Office",
      notes: "Planning",
      status: "SCHEDULED",
      version: 0,
      proposedStartsAt: null,
      rescheduleNote: null,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      bookings: [],
    }
    state.meetings.set("shared-design", [meeting])
    await mock(page, state, "STAFF")
    await page.route(
      "**/api/request-conversations/shared-design/meetings/modal-meeting",
      async (route) => {
        const action = route.request().postDataJSON() as {
          type: string
          location: string
        }
        expect(action.type).toBe("RESCHEDULE")
        expect(action.location).toBe("New office")
        meeting.location = action.location
        meeting.version++
        await route.fulfill({ json: { meeting } })
      },
    )
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    await chat
      .getByRole("button", { name: "Reschedule meeting", exact: true })
      .click()
    const modal = page.getByRole("dialog", {
      name: "Reschedule meeting",
      exact: true,
    })
    await expect(modal).toBeVisible()
    await modal
      .getByLabel("Meeting link or location", { exact: true })
      .fill("New office")
    await modal
      .getByRole("button", { name: "Confirm new schedule", exact: true })
      .click()
    await expect(modal).toHaveCount(0)
    await expect(chat.getByText("New office", { exact: true })).toBeVisible()
  })

  test(`client requests a reschedule for a general conversation meeting at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    const startsAt = new Date(Date.now() + 86_400_000).toISOString()
    const meeting: ConversationMeeting = {
      id: "general-meeting",
      conversationId: "shared-design",
      startsAt,
      endsAt: new Date(Date.now() + 88_200_000).toISOString(),
      location: "Office",
      notes: "General catch-up",
      status: "SCHEDULED",
      version: 0,
      proposedStartsAt: null,
      rescheduleNote: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      bookings: [],
    }
    state.meetings.set("shared-design", [meeting])
    await mock(page, state, "USER")
    await page.route(
      "**/api/request-conversations/shared-design/meetings/general-meeting",
      async (route) => {
        const action = route.request().postDataJSON() as {
          type: string
          startsAt: string
          note: string
          expectedVersion: number
        }
        expect(action.type).toBe("REQUEST_RESCHEDULE")
        expect(action.expectedVersion).toBe(0)
        meeting.proposedStartsAt = action.startsAt
        meeting.rescheduleNote = action.note
        meeting.version++
        return route.fulfill({ json: { meeting } })
      },
    )
    await page.goto("/messages?request=shared-design")
    const log = page.getByRole("log", { name: "Conversation messages" })
    await log
      .getByRole("button", { name: "Request reschedule", exact: true })
      .click()
    const modal = page.getByRole("dialog", {
      name: "Request reschedule",
      exact: true,
    })
    await expect(modal).toBeVisible()
    const later = new Date(Date.now() + 2 * 86_400_000)
    await modal
      .getByLabel("Requested date and time", { exact: true })
      .fill(
        new Date(later.getTime() - later.getTimezoneOffset() * 60_000)
          .toISOString()
          .slice(0, 16),
      )
    await modal
      .getByLabel("Reason for rescheduling", { exact: true })
      .fill("Please move our general catch-up")
    await modal
      .getByRole("button", { name: "Send reschedule request", exact: true })
      .click()
    await expect(modal).toHaveCount(0)
    await expect(log).toContainText(
      "The existing schedule remains until the department head confirms a change.",
    )
    await expect(
      log.getByRole("button", { name: "Request reschedule", exact: true }),
    ).toBeDisabled()
    await expect(
      log.getByRole("button", { name: "Cancel meeting", exact: true }),
    ).toHaveCount(0)
    expect(meeting.startsAt).toBe(startsAt)
  })
}

for (const role of ["USER", "STAFF"] as const) {
  for (const width of [1440, 390]) {
    test(`${role} keeps one shared conversation while viewing booking details at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 920 })
      const state = sharedFixture()
      const imageUrl =
        "https://profile-test.supabase.co/storage/v1/object/public/service-images/profile.png"
      state.conversations![0]!.acceptedDepartment!.head!.imageUrl = imageUrl
      state.conversations![0]!.client.imageUrl = imageUrl
      await page.route("https://profile-test.supabase.co/**", (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" />',
        }),
      )
      await mock(page, state, role)
      await page.goto("/messages")
      const nav = page.getByRole("navigation", {
        name: "Conversations",
        exact: true,
      })
      const conversationLink = nav.locator('a[href*="request=shared-design"]')
      await expect(conversationLink).toHaveCount(1)
      await conversationLink.click()
      const chat = page.getByRole("region", { name: "Request conversation" })
      const log = chat.getByRole("log", { name: "Conversation messages" })
      await expect(log.getByRole("article")).toHaveCount(4)
      await chat
        .getByLabel("Message", { exact: true })
        .fill("A shared draft for the department")
      await chat
        .getByRole("button", { name: "Show conversation information" })
        .click()
      await expect(log).toBeHidden()
      const panel = page.getByRole("complementary", { name: "Request context" })
      await expect(panel.locator("img").first()).toHaveAttribute(
        "src",
        imageUrl,
      )
      await expect(
        panel.getByText("Booked services", { exact: false }),
      ).toHaveCount(0)
      await expect(panel.getByLabel("Workflow progress")).toHaveCount(0)
      await expect(
        chat
          .locator("header")
          .getByRole("tablist", { name: "Conversation information sections" }),
      ).toBeVisible()
      await chat.getByRole("tab", { name: "Booked services" }).click()
      await expect(
        panel.getByText("Service details", { exact: true }),
      ).toBeVisible()
      const reads: string[] = []
      page.on("request", (request) => {
        if (
          new URL(request.url()).pathname ===
          "/api/request-conversations/shared-design"
        )
          reads.push(request.url())
      })
      let releaseWorkflow = () => {}
      const workflowGate = new Promise<void>((resolve) => {
        releaseWorkflow = resolve
      })
      await page.route("**/api/request-workflows/seo", async (route) => {
        await workflowGate
        await route.fallback()
      })
      const panelElement = await panel.elementHandle()
      const detailsElement = await panel
        .locator("details")
        .first()
        .elementHandle()
      const serviceDetailsElement = await panel
        .getByText("Service details", { exact: true })
        .locator("..")
        .elementHandle()
      await panel.getByRole("button", { name: /SEO SR-102/ }).click()
      await expect(panel.getByRole("status")).toHaveText(
        "Loading service details…",
      )
      expect(
        await panelElement!.evaluate((element) => element.isConnected),
      ).toBe(true)
      expect(
        await detailsElement!.evaluate(
          (element) => element instanceof HTMLDetailsElement && element.open,
        ),
      ).toBe(true)
      expect(
        await serviceDetailsElement!.evaluate(
          (element) => element instanceof HTMLDetailsElement && element.open,
        ),
      ).toBe(true)
      await expect(
        panel.getByRole("button", { name: /SEO SR-102/ }),
      ).toHaveAttribute("aria-pressed", "true")
      releaseWorkflow()
      await expect(
        panel.getByText("SEO", { exact: true }).first(),
      ).toBeVisible()
      await expect(
        panel.getByText("Requirements for SR-102", { exact: true }),
      ).toBeVisible()
      await chat.getByRole("tab", { name: "Files and media" }).click()
      await expect(
        panel.getByText("Files for the selected booking"),
      ).toBeVisible()
      await chat.getByRole("tab", { name: "Conversation info" }).click()
      await expect(
        panel.getByRole("button", { name: "Messages", exact: true }),
      ).toBeVisible()
      expect(
        await panelElement!.evaluate((element) => element.isConnected),
      ).toBe(true)
      expect(
        await detailsElement!.evaluate(
          (element) => element instanceof HTMLDetailsElement && element.open,
        ),
      ).toBe(true)
      expect(
        await serviceDetailsElement!.evaluate(
          (element) => element instanceof HTMLDetailsElement && element.open,
        ),
      ).toBe(true)
      await panel.getByRole("button", { name: "Messages", exact: true }).click()
      await expect(panel).toBeHidden()
      await expect(log.getByRole("article")).toHaveCount(4)
      for (const text of [
        "Let us discuss all our services here.",
        "Website discussion for SR-101",
        "SEO discussion for SR-102",
        "Website discussion for SR-103",
      ])
        await expect(log.getByText(text, { exact: true })).toBeVisible()
      await expect(chat.getByLabel("Message", { exact: true })).toHaveValue(
        "A shared draft for the department",
      )
      await expect(
        chat.getByLabel("Message context", { exact: true }),
      ).toHaveCount(0)
      expect(reads).toEqual([])
      const sends: Record<string, unknown>[] = []
      await page.route(
        "**/api/request-conversations/shared-design/messages",
        (route) => {
          const input = route.request().postDataJSON() as {
            body: string
            clientMessageId: string
          }
          sends.push(input)
          return route.fulfill({
            status: 201,
            json: {
              message: {
                ...state.threadMessages.get("shared-design")![0]!,
                id: "new-general-message",
                body: input.body,
                clientMessageId: input.clientMessageId,
                createdAt: new Date().toISOString(),
                booking: null,
              },
            },
          })
        },
      )
      await chat
        .getByRole("button", { name: "Send message", exact: true })
        .click()
      await expect(
        log.getByText("A shared draft for the department", { exact: true }),
      ).toBeVisible()
      expect(sends).toHaveLength(1)
      expect(sends[0]).not.toHaveProperty("bookingId")
      await expect(page).toHaveURL(/request=shared-design$/)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
    })
  }
}

for (const width of [1440, 390]) {
  test(`request information opens a booking sheet at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    await mock(page, sharedFixture(), "STAFF")
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    await chat.getByRole("button", { name: "Open request actions" }).click()
    await page
      .getByRole("menuitem", { name: "Request information", exact: true })
      .click()
    const sheet = chat.getByRole("region", {
      name: "Request information: choose a booking",
    })
    await expect(sheet).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await sheet
      .getByRole("radio", { name: "Website SR-101", exact: true })
      .check()
    const proceed = sheet.getByRole("button", { name: "Continue", exact: true })
    await expect(proceed).toBeEnabled()
    await proceed.click()
    await expect(
      chat.getByRole("region", { name: "Request information", exact: true }),
    ).toBeVisible()
  })
  test(`department head chooses a tool before its booking at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    state.conversations![0]!.bookings![2]!.status = "CANCELLED"
    state.conversations![0]!.bookings![2]!.workflowState = "CANCELLED"
    state.conversations![0]!.bookings!.push({
      ...state.conversations![0]!.bookings![0]!,
      id: "agreement-booking",
      referenceNumber: "SR-104",
      workflowState: "AGREEMENT_PAYMENT_PENDING",
    })
    await mock(page, state, "STAFF")
    let failWorkflow = true
    await page.route("**/api/request-workflows/website", (route) =>
      failWorkflow
        ? route.fulfill({
            status: 503,
            json: { error: "Booking tools temporarily unavailable" },
          })
        : route.fallback(),
    )
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    const tools = chat.getByRole("button", {
      name: "Open request actions",
      exact: true,
    })
    await tools.click()
    const menu = page.getByRole("menu")
    await expect(menu.getByRole("radio")).toHaveCount(0)
    for (const name of [
      "Attach file",
      "Request information",
      "Schedule consultation/meeting",
      "Create quotation",
    ])
      await expect(
        menu.getByRole("menuitem", { name, exact: true }),
      ).toBeEnabled()
    await expect(menu.getByRole("menuitem")).toHaveCount(4)
    for (const name of [
      "Payment and commencement",
      "Approver assignments",
      "Internal notes",
      "Staffing and workload",
      "Workflow controls",
      "Project activation",
    ])
      await expect(
        menu.getByRole("menuitem", { name, exact: true }),
      ).toHaveCount(0)
    await menu
      .getByRole("menuitem", { name: "Create quotation", exact: true })
      .click()
    let context = page.getByRole("region", {
      name: "Create quotation: choose a booking",
    })
    const proceed = context.getByRole("button", {
      name: "Continue",
      exact: true,
    })
    await expect(proceed).toBeDisabled()
    await expect(context.locator("input:checked")).toHaveCount(0)
    await expect(context.getByRole("radio")).toHaveCount(1)
    await expect(context).toContainText("Some services could not be checked.")
    failWorkflow = false
    await context
      .getByRole("button", { name: "Retry booking options", exact: true })
      .click()
    await expect(context.getByRole("radio")).toHaveCount(2)
    await context
      .getByRole("radio", { name: "Website SR-101", exact: true })
      .check()
    await expect(context).toContainText("Couldn't load tools for this booking.")
    await context
      .getByRole("button", { name: "Retry booking tools", exact: true })
      .click()
    await expect(proceed).toBeEnabled()
    await page.screenshot({
      path: `test-results/tool-booking-picker-${width}.png`,
      fullPage: true,
    })
    await proceed.click()
    const consultation = chat.getByRole("region", {
      name: "Prepare quotation",
      exact: true,
    })
    await expect(consultation).toContainText("Website · SR-101")
    await consultation
      .getByRole("button", {
        name: "Close prepare quotation draft",
        exact: true,
      })
      .click()
    await tools.click()
    await menu
      .getByRole("menuitem", { name: "Create quotation", exact: true })
      .click()
    context = page.getByRole("region", {
      name: "Create quotation: choose a booking",
    })
    await expect(context.locator("input:checked")).toHaveCount(0)
    await expect(
      context.getByRole("radio", { name: "Website SR-103", exact: true }),
    ).toHaveCount(0)
    await expect(
      context.getByRole("radio", { name: "Website SR-104", exact: true }),
    ).toHaveCount(0)
    await expect(context.getByRole("radio")).toHaveCount(2)
    await expect(
      context.getByRole("button", { name: "Continue", exact: true }),
    ).toBeDisabled()
    await context
      .getByRole("radio", { name: "SEO SR-102", exact: true })
      .check()
    await context.getByRole("button", { name: "Continue", exact: true }).click()
    await expect(
      chat.getByRole("region", { name: "Prepare quotation", exact: true }),
    ).toContainText("SEO · SR-102")
    await expect(chat.getByRole("log").getByRole("article")).toHaveCount(4)
    await expect(page).toHaveURL(/request=shared-design$/)
    await expect(
      chat.getByLabel("Message context", { exact: true }),
    ).toHaveCount(0)
  })
}
for (const width of [1440, 390]) {
  test(`quotation options refresh eligibility and show an empty state at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    await mock(page, state, "STAFF")
    await page.goto("/messages?request=shared-design")
    const tools = page.getByRole("button", {
      name: "Open request actions",
      exact: true,
    })
    await tools.click()
    await page
      .getByRole("menuitem", { name: "Create quotation", exact: true })
      .click()
    const context = page.getByRole("region", {
      name: "Create quotation: choose a booking",
    })
    await expect(context.getByRole("radio")).toHaveCount(3)
    await context.getByRole("button", { name: "Cancel", exact: true }).click()
    for (const booking of state.conversations![0]!.bookings!)
      booking.workflowState = "AGREEMENT_PAYMENT_PENDING"
    await tools.click()
    await expect(
      page.getByRole("menuitem", { name: "Create quotation", exact: true }),
    ).toBeEnabled()
    await page
      .getByRole("menuitem", { name: "Create quotation", exact: true })
      .click()
    await expect(context).toContainText("No eligible services for this action.")
    await expect(context.getByRole("radio")).toHaveCount(0)
    await expect(
      context.getByRole("button", { name: "Continue", exact: true }),
    ).toBeDisabled()
    await context.getByRole("button", { name: "Cancel", exact: true }).click()
    await page.reload()
    await tools.click()
    await expect(
      page.getByRole("menuitem", { name: "Create quotation", exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("menuitem", { name: "Project activation", exact: true }),
    ).toHaveCount(0)
    await expect(page.getByRole("menuitem")).toHaveCount(3)
    await expect(page).toHaveURL(/request=shared-design$/)
  })
}

for (const width of [1440, 390]) {
  test(`shared timeline keeps booking cards usable without selecting them at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = sharedFixture()
    state.threadMessages.get("shared-design")![0]!.sender = {
      id: "client-1",
      fullName: "Mara Client",
    }
    await mock(page, state, "STAFF")
    const seo: Workflow = {
      request: {
        id: "seo",
        referenceNumber: "SR-102",
        title: "SEO request",
        serviceName: "SEO",
        packageName: null,
        pricingModel: "CUSTOM_QUOTE",
        goals: "Reach customers",
        requirements: "SEO requirements",
        expectedTimeline: "Six weeks",
        client: { id: "client-1", fullName: "Mara Client" },
        department: { id: "design", name: "Design" },
      },
      state: "READY_FOR_ACTIVATION",
      previousState: null,
      version: 1,
      nextAction: "Verify payment",
      consultationRequired: false,
      quotationApprovalRequired: false,
      permissions: {
        manage: true,
        isClient: false,
        approveQuotation: false,
        verifyPayment: false,
      },
      requirements: [],
      consultations: [],
      quotations: [],
      approval: {
        quotationId: "seo-quote",
        amount: "1500.00",
        currency: "PHP",
        approvedById: "client-1",
        approvedAt: "2026-10-30T09:00:00Z",
      },
      internal: {
        staff: [],
        approvers: [],
        quotationApproverId: null,
        paymentVerifierId: null,
        events: [],
      },
      agreement: null,
      project: null,
      files: [
        {
          id: "seo-file",
          name: "seo-payment-receipt.pdf",
          mimeType: "application/pdf",
          size: 2048,
          uploaderId: "client-1",
          createdAt: "2026-10-30T10:10:00Z",
        },
      ],
      payment: {
        id: "seo-payment",
        mandatory: true,
        amount: "1500.00",
        currency: "PHP",
        status: "VERIFIED",
        proofFileId: null,
        reference: "BANK-SEO",
      },
      events: [
        {
          id: "seo-file-event",
          type: "FILE_SUBMITTED",
          summary: "File submitted: seo-payment-receipt.pdf",
          entityId: "seo-file",
          createdAt: "2026-10-30T10:10:00Z",
          actor: null,
        },
        {
          id: "seo-payment-event",
          type: "PAYMENT_VERIFIED",
          summary: "Payment was verified.",
          entityId: "seo-payment",
          createdAt: "2026-10-30T10:15:00Z",
          actor: { id: "client-1", fullName: "Mara Client" },
        },
      ],
    }
    await page.route("**/api/request-workflows/seo", (route) =>
      route.fulfill({ json: seo }),
    )
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    const log = chat.getByRole("log", { name: "Conversation messages" })
    await expect(log.getByRole("article")).toHaveCount(6)
    const fileMessage = log.locator(
      '[data-conversation-message-id="file-seo-file"]',
    )
    await expect(fileMessage).toBeVisible()
    await expect(fileMessage.getByText("MC", { exact: true })).toBeVisible()
    const fileMarginTop = await fileMessage.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).marginTop),
    )
    expect(fileMarginTop).toBeGreaterThan(0)
    await expect(
      log.getByRole("button", { name: "View booking", exact: true }),
    ).toHaveCount(0)
    await expect(
      log.getByRole("article").getByRole("button", { name: /SR-10/ }),
    ).toHaveCount(0)
    await expect(
      log.getByRole("button", {
        name: "Download seo-payment-receipt.pdf",
        exact: true,
      }),
    ).toBeVisible()
    await expect(log.getByText("10/30/2026", { exact: true })).toHaveCount(1)
    await chat
      .getByLabel("Message", { exact: true })
      .fill("A shared reply stays here")
    await expect(log.getByText("Paid", { exact: true })).toBeVisible()
    const paymentRow = log.locator(
      '[data-conversation-message-id="event-seo-payment-event"]',
    )
    await expect(paymentRow.getByText("MC", { exact: true })).toBeVisible()
    const [paymentBox, messageBox] = await Promise.all([
      paymentRow.locator("section").boundingBox(),
      log
        .getByText("Let us discuss all our services here.", { exact: true })
        .boundingBox(),
    ])
    expect(paymentBox!.x).toBeCloseTo(messageBox!.x, 0)
    const panel = await showBookingInfo(page)
    await expect(panel.locator('button[aria-pressed="true"]')).toContainText(
      "SR-101",
    )
    await page.getByRole("button", { name: "Close message details" }).click()
    const before = await log
      .locator('[data-booking-event="seo"]')
      .allTextContents()
    await chat
      .getByRole("button", { name: "Open request actions", exact: true })
      .click()
    const activation = page.getByRole("menuitem", {
      name: "Project activation",
      exact: true,
    })
    await expect(page.getByRole("menuitem").last()).toHaveText(
      "Project activation",
    )
    await activation.click()
    const picker = page.getByRole("region", {
      name: "Project activation: choose a booking",
      exact: true,
    })
    await picker.getByRole("radio", { name: "SEO SR-102", exact: true }).check()
    await picker.getByRole("button", { name: "Continue", exact: true }).click()
    const setup = page.getByRole("region", {
      name: "Activate project",
      exact: true,
    })
    await expect(setup).toContainText("SR-102")
    await expect(setup).toContainText(
      "No employees are assigned to this department.",
    )
    await expect(
      setup.getByRole("button", { name: "Approve staffing", exact: true }),
    ).toBeDisabled()
    await setup.getByRole("button", { name: "Cancel", exact: true }).click()
    await showBookingInfo(page)
    await expect(panel.locator('button[aria-pressed="true"]')).toContainText(
      "SR-102",
    )
    await page.getByRole("button", { name: "Close message details" }).click()
    expect(
      await log.locator('[data-booking-event="seo"]').allTextContents(),
    ).toEqual(before)
    await expect(chat.getByLabel("Message", { exact: true })).toHaveValue(
      "A shared reply stays here",
    )
    await expect(page).toHaveURL(/request=shared-design$/)
    await page.screenshot({
      path: `test-results/shared-timeline-${width}.png`,
      fullPage: true,
    })
  })
}

test("project activation footer covers the bottom of the staff list in Messages", async ({
  page,
}) => {
  const state = sharedFixture()
  const workflow = sharedSeoWorkflow()
  workflow.state = "READY_FOR_ACTIVATION"
  workflow.permissions = {
    ...workflow.permissions,
    manage: true,
    isClient: false,
  }
  workflow.approval = {
    quotationId: "seo-quote",
    amount: "1500.00",
    currency: "PHP",
    approvedById: "client-1",
    approvedAt: "2026-10-30T09:00:00Z",
  }
  workflow.internal = {
    staff: Array.from({ length: 24 }, (_, index) => ({
      id: `employee-${index}`,
      fullName: `Employee ${index + 1}`,
      position: "Designer",
      status: "ACTIVE",
      skills: [],
      activeProjectCount: 0,
      assigned: index === 0,
    })),
    approvers: [],
    quotationApproverId: null,
    paymentVerifierId: null,
    events: [],
  }
  state.workflowOverrides.set("seo", workflow)
  await mock(page, state, "STAFF")
  await page.goto("/messages?request=shared-design")
  const chat = page.getByRole("region", { name: "Request conversation" })
  await chat.getByRole("button", { name: "Open request actions" }).click()
  await page.getByRole("menuitem", { name: "Project activation" }).click()
  await chat.getByRole("radio", { name: "SEO SR-102" }).check()
  await chat.getByRole("button", { name: "Continue", exact: true }).click()
  const sheet = chat.getByRole("region", {
    name: "Activate project",
    exact: true,
  })
  const cancel = sheet.getByRole("button", { name: "Cancel", exact: true })
  await expect(cancel).toBeInViewport()
  await sheet.evaluate((element) => {
    element.scrollTop = 240
  })
  await expect
    .poll(() =>
      cancel.evaluate((button) => {
        const sheet = button.closest("section")!
        const { left, bottom } = sheet.getBoundingClientRect()
        const bottomSurface = document.elementFromPoint(left + 24, bottom - 5)
        return sheet.scrollTop > 0 && bottomSurface === button.parentElement
      }),
    )
    .toBe(true)
  await cancel.click()
  await expect(sheet).toBeHidden()
})

test("pagination and head handoff retain direct conversation entries", async ({
  page,
}) => {
  const state = sharedFixture()
  const original = state.conversations![0]!
  state.moreConversations = [
    {
      ...original,
      id: "shared-marketing",
      acceptedDepartment: {
        id: "marketing",
        name: "Marketing",
        head: { id: "marketing-head", fullName: "Alex Head" },
      },
    },
  ]
  await page.clock.install()
  await mock(page, state, "USER")
  await page.goto("/messages")
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await expect(nav.locator("[data-conversation-id]")).toHaveCount(1)
  await nav
    .getByRole("button", { name: "Load more conversations", exact: true })
    .click()
  await expect(nav.locator("[data-conversation-id]")).toHaveCount(2)
  original.acceptedDepartment!.head = {
    id: "replacement",
    fullName: "Rae Head",
  }
  await page.clock.fastForward(30_000)
  await expect(
    nav.getByRole("link", { name: /^Rae Head, Design: 3 bookings/ }),
  ).toHaveAttribute("href", "/messages?request=shared-design")
  await expect(nav.locator("[data-conversation-id]")).toHaveCount(2)
})

test("collapsed rail opens department conversations directly", async ({
  page,
}) => {
  const state = sharedFixture()
  state.conversations!.push({
    ...state.conversations![0]!,
    id: "marketing",
    acceptedDepartment: {
      id: "marketing",
      name: "Marketing",
      head: { id: "head-2", fullName: "Alex Head" },
    },
  })
  await mock(page, state, "USER")
  await page.goto("/messages?request=marketing")
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await nav
    .getByRole("button", { name: "Collapse conversations", exact: true })
    .click()
  await expect(nav).toHaveCSS("width", "76px")
  await expect(nav.locator("[data-conversation-id]")).toHaveCount(2)
  await nav.getByRole("link", { name: /^Dani Head, Design:/ }).click()
  await expect(page).toHaveURL(/request=shared-design$/)
  await expect(page.getByLabel("Message", { exact: true })).toBeEnabled()
})

test("department heads keep clients with identical names in separate conversations", async ({
  page,
}) => {
  const state = sharedFixture()
  state.conversations!.push({
    ...state.conversations![0]!,
    id: "other-client",
    client: { id: "client-2", fullName: "Mara Client" },
    bookings: [
      { ...state.conversations![0]!.bookings![0]!, id: "other-client-booking" },
    ],
  })
  await mock(page, state, "STAFF")
  await page.goto("/messages")
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  const clients = nav.getByRole("link", { name: /^Mara Client, Design:/ })
  await expect(clients).toHaveCount(2)
  await clients.filter({ hasText: "1 booking" }).click()
  await expect(page).toHaveURL(/request=other-client$/)
  await expect(nav.locator('[aria-current="page"]')).toHaveAttribute(
    "href",
    "/messages?scope=service&request=other-client",
  )
})
for (const role of ["USER", "STAFF"] as const) {
  for (const width of [1440, 390]) {
    test(`${role} views a closed service thread in Archived conversations at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 920 })
      const state = sharedFixture()
      for (const [
        index,
        booking,
      ] of state.conversations![0]!.bookings!.entries())
        booking.status = index % 2 ? "CANCELLED" : "CLOSED"
      await mock(page, state, role)
      await page.goto(
        role === "STAFF" ? "/messages?scope=service" : "/messages",
      )
      const nav = page.getByRole("navigation", { name: "Conversations" })
      const row = nav.locator('[data-conversation-id="shared-design"]')
      await expect(row).toHaveCount(0)
      await nav.getByRole("button", { name: "Archived conversations" }).click()
      await row.getByRole("link").click()
      await expect(page).toHaveURL(/view=archived/)
      const chat = page.getByRole("region", { name: "Request conversation" })
      const history = chat.getByRole("log", { name: "Conversation messages" })
      await expect(
        history.getByText("SEO discussion for SR-102", { exact: true }),
      ).toBeVisible()
      await expect(
        chat.getByText("Archived · Read-only", { exact: true }),
      ).toBeVisible()
      await expect(
        chat.getByText(
          /This chat is closed because there are no active bookings/,
        ),
      ).toBeVisible()
      await expect(
        chat.getByRole("form", { name: "Send a message" }),
      ).toHaveCount(0)
      await expect(
        chat.getByRole("button", { name: /Actions for .*message/ }),
      ).toHaveCount(0)
      await expect(
        chat.getByRole("button", { name: "Delete conversation for me" }),
      ).toHaveCount(0)
      await expect(await showBookingInfo(page)).toContainText(
        "No current booked services.",
      )
      await page.reload()
      await expect(
        history.getByText("SEO discussion for SR-102", { exact: true }),
      ).toBeVisible()
      await expect(
        chat.getByRole("form", { name: "Send a message" }),
      ).toHaveCount(0)
      expect(state.deletedConversations.size).toBe(0)
    })
  }
}

for (const role of ["USER", "STAFF"] as const) {
  for (const width of [1440, 390]) {
    for (const scenario of ["none", "ended"] as const) {
      test(`${role} retains chat details with ${scenario} current bookings at ${width}px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.clock.install()
        const state = sharedFixture()
        const bookings = state.conversations![0]!.bookings!
        for (const [index, booking] of bookings.entries())
          booking.status = index % 2 ? "CANCELLED" : "CLOSED"
        if (scenario === "none") state.conversations![0]!.bookings = []
        await mock(page, state, role)
        await page.route(
          "**/api/request-conversations/shared-design/events",
          (route) => route.continue({ url: `${streamOrigin}/events` }),
        )
        const workflowReads: string[] = []
        await page.route("**/api/request-workflows/*", async (route) => {
          const id = new URL(route.request().url()).pathname.split("/").at(-1)!
          if (bookings.some((booking) => booking.id === id))
            workflowReads.push(id)
          await route.fallback()
        })
        await page.goto("/messages?request=shared-design")
        const chat = page.getByRole("region", { name: "Request conversation" })
        await expect(
          chat.getByText("Let us discuss all our services here.", {
            exact: true,
          }),
        ).toBeVisible()
        await expect(page).toHaveURL(/view=archived/)
        await expect.poll(() => connections.size).toBeGreaterThan(0)
        const panel = await showBookingInfo(page)
        await expect(
          panel.getByText("No current booked services.", { exact: true }),
        ).toBeVisible()
        await expect(
          panel.getByText("Service details", { exact: true }),
        ).toHaveCount(0)
        await expect
          .poll(() => [...workflowReads].sort())
          .toEqual(
            scenario === "none" ? [] : bookings.map(({ id }) => id).sort(),
          )
        if (scenario === "ended") {
          await page.clock.fastForward(16_000)
          // Ordinary message refreshes and timers do not reload ended workflows.
          expect(workflowReads).toHaveLength(bookings.length)
          bookings[1]!.updatedAt = "2026-12-01T00:00:00Z"
          await page.clock.fastForward(6_000)
          await expect
            .poll(
              () => workflowReads.filter((id) => id === bookings[1]!.id).length,
            )
            .toBe(2)
          expect(workflowReads).toHaveLength(bookings.length + 1)
        }
        state.conversations![0]!.bookings = bookings
        bookings[0]!.status = "UNDER_REVIEW"
        emit()
        await expect(page).toHaveURL(/request=shared-design$/)
        await expect(
          panel.getByRole("button", { name: /SR-101/ }),
        ).toBeVisible()
        await expect(
          panel.getByText("Service details", { exact: true }),
        ).toBeVisible()
        bookings[0]!.status = "CLOSED"
        emit()
        await expect(page).toHaveURL(/view=archived/)
        await expect(
          panel.getByText("No current booked services.", { exact: true }),
        ).toBeVisible()
        await expect(
          panel.getByText("Service details", { exact: true }),
        ).toHaveCount(0)
        await page.getByRole("tab", { name: "Conversation info" }).click()
        await expect(
          panel.getByText("Conversation info", { exact: true }),
        ).toBeVisible()
        await page
          .getByRole("button", { name: "Close message details" })
          .click()
        await expect(
          chat.getByText(
            /This chat is closed because there are no active bookings/,
          ),
        ).toBeVisible()
      })
    }
  }

  test(`${role} keeps ended bookings in the shared conversation but hides them from context`, async ({
    page,
  }) => {
    const state = sharedFixture()
    state.conversations![0]!.bookings![0]!.status = "CLOSED"
    state.conversations![0]!.bookings![1]!.status = "CANCELLED"
    await mock(page, state, role)
    await page.goto("/messages?request=shared-design")
    const chat = page.getByRole("region", { name: "Request conversation" })
    await expect(
      chat.getByText("Website discussion for SR-101", { exact: true }),
    ).toBeVisible()
    const panel = await showBookingInfo(page)
    await expect(panel.getByRole("button", { name: /SR-101/ })).toHaveCount(0)
    await expect(panel.getByRole("button", { name: /SR-102/ })).toHaveCount(0)
    await expect(panel.getByRole("button", { name: /SR-103/ })).toBeVisible()
    await page.getByRole("button", { name: "Close message details" }).click()
    await expect(
      chat.getByRole("textbox", { name: "Message", exact: true }),
    ).toBeVisible()
    await page
      .getByRole("button", { name: "Archived conversations", exact: true })
      .click()
    const nav = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    await expect(
      nav.locator('[data-conversation-id="shared-design"]'),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "Active conversations", exact: true })
      .click()
    await expect(
      nav.locator('[data-conversation-id="shared-design"]'),
    ).toBeVisible()
  })
}

test("archive filtering remains operable by keyboard and pointer", async ({
  page,
}) => {
  await mock(page, sharedFixture(), "USER")
  await page.goto("/messages")

  const archive = page.getByRole("button", {
    name: "Archived conversations",
    exact: true,
  })
  await expect(archive).toBeVisible()
  await archive.focus()
  await expect(archive).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/messages\?view=archived$/)
  await page
    .getByRole("button", { name: "Active conversations", exact: true })
    .click()
  await expect(page).toHaveURL(/\/messages\?view=active$/)
  await expect(
    page.locator('[data-conversation-id="shared-design"]'),
  ).toBeVisible()
})

for (const width of [1440, 390]) {
  for (const role of ["STAFF", "USER"] as const) {
    test(
      role + " only sees relevant tools for active projects at " + width + "px",
      async ({ page }) => {
        await page.setViewportSize({ width, height: 920 })
        const state = sharedFixture()
        for (const booking of state.conversations![0]!.bookings!)
          booking.workflowState = "ACTIVE_PROJECT"
        await mock(page, state, role)
        await page.goto("/messages?request=shared-design")
        await page
          .getByRole("button", {
            name:
              role === "STAFF"
                ? "Open request actions"
                : "Open attachment options",
            exact: true,
          })
          .click()
        const menu = page.getByRole("menu")
        await expect(
          menu.getByRole("menuitem", { name: "Attach file", exact: true }),
        ).toBeVisible()
        await expect(menu.getByRole("menuitem")).toHaveCount(
          role === "STAFF" ? 2 : 1,
        )
        if (role === "STAFF")
          await expect(
            menu.getByRole("menuitem", {
              name: "Schedule consultation/meeting",
              exact: true,
            }),
          ).toBeVisible()
        for (const name of [
          "Request information",
          "Create quotation",
          "Project activation",
          "Payment and commencement",
          "Approver assignments",
          "Internal notes",
          "Staffing and workload",
          "Workflow controls",
        ])
          await expect(
            menu.getByRole("menuitem", { name, exact: true }),
          ).toHaveCount(0)
        await menu
          .getByRole("menuitem", { name: "Attach file", exact: true })
          .click()
        const sheet = page.getByRole("region", {
          name: "Attach file: choose a booking",
          exact: true,
        })
        await expect(sheet).toBeVisible()
        await expect(page.getByRole("dialog")).toHaveCount(0)
        await sheet
          .getByRole("radio", { name: "Website SR-101", exact: true })
          .check()
        const proceed = sheet.getByRole("button", {
          name: "Continue",
          exact: true,
        })
        await expect(proceed).toBeEnabled()
        const chooser = page.waitForEvent("filechooser")
        await proceed.click()
        await (
          await chooser
        ).setFiles({
          name: "brief.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("brief"),
        })
        await expect(page.getByText("brief.txt", { exact: true })).toBeVisible()
      },
    )
  }
}

test("attached file messages show sender avatar and vertical margin", async ({
  page,
}) => {
  const imageUrl =
    "https://profile-test.supabase.co/storage/v1/object/public/service-images/profile.png"
  await page.route(imageUrl, (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lY4AAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  )
  const state = stateFixture()
  const headFile: Workflow["files"][number] = {
    id: "head-file",
    name: "proposal-notes.pdf",
    size: 4096,
    mimeType: "application/pdf",
    uploaderId: "head-1",
    createdAt: "2026-10-30T10:05:00Z",
  }
  const secondHeadFile: Workflow["files"][number] = {
    id: "head-file-2",
    name: "scope-checklist.pdf",
    size: 2048,
    mimeType: "application/pdf",
    uploaderId: "head-1",
    createdAt: "2026-10-30T10:06:00Z",
  }
  state.workflowOverrides.set("booking-1", {
    files: [headFile, secondHeadFile],
    events: [
      {
        id: "head-file-event",
        type: "FILE_SUBMITTED",
        summary: "File submitted: proposal-notes.pdf",
        entityId: "head-file",
        createdAt: headFile.createdAt,
        actor: { id: "head-1", fullName: "Dana Head" },
      },
      {
        id: "head-file-event-2",
        type: "FILE_SUBMITTED",
        summary: "File submitted: scope-checklist.pdf",
        entityId: "head-file-2",
        createdAt: secondHeadFile.createdAt,
        actor: { id: "head-1", fullName: "Dana Head" },
      },
    ],
  })
  await mock(page, state, "USER")
  await page.goto("/messages?request=booking-1")
  const log = page
    .getByRole("region", { name: "Request conversation" })
    .getByRole("log", { name: "Conversation messages" })
  const firstFile = log.locator(
    '[data-conversation-message-id="file-head-file"]',
  )
  const secondFile = log.locator(
    '[data-conversation-message-id="file-head-file-2"]',
  )
  await expect(firstFile).toBeVisible()
  await expect(secondFile).toBeVisible()
  await expect(secondFile.locator("img").first()).toHaveAttribute(
    "src",
    imageUrl,
  )
  const margins = await Promise.all([
    firstFile.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).marginTop),
    ),
    secondFile.evaluate((node) =>
      Number.parseFloat(getComputedStyle(node).marginTop),
    ),
  ])
  expect(margins[0]).toBeGreaterThan(0)
  expect(margins[1]).toBeGreaterThan(0)
})
