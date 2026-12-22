import type { Page } from "@playwright/test"
import type { Workflow } from "../../src/features/request-workflow/model/workflow"

export function workflowFixture(): Workflow {
  return {
    request: {
      id: "request-1",
      referenceNumber: "REQ-2026-1001",
      title: "Business website",
      serviceName: "Website Development",
      packageName: "Business Website",
      pricingModel: "CUSTOM_QUOTE",
      goals: "Reach new customers",
      requirements: "Five accessible pages",
      expectedTimeline: "Six weeks",
      client: { id: "client-1", fullName: "Mara Client" },
      department: { id: "design", name: "Design" },
    },
    state: "CLIENT_APPROVAL",
    previousState: null,
    version: 3,
    nextAction: "Review the latest quotation and record your decision.",
    consultationRequired: false,
    quotationApprovalRequired: false,
    checkoutMode: "xendit-test",
    permissions: {
      manage: false,
      isClient: true,
      approveQuotation: false,
      verifyPayment: false,
    },
    requirements: [],
    files: [],
    consultations: [],
    quotations: [
      {
        id: "quote-1",
        version: 1,
        status: "SENT",
        scope: "Design and build a five-page website.",
        deliverables: ["Five accessible pages", "Production deployment"],
        lineItems: [
          {
            description: "Website delivery",
            quantity: 1,
            unitPrice: "25000.00",
          },
        ],
        total: "25000.00",
        currency: "PHP",
        timeline: "Six weeks",
        paymentTerms: "50% before commencement",
        paymentDue: "12500.00",
        validUntil: "2030-12-01T08:00:00.000Z",
        decisionNote: null,
        createdAt: "2026-10-30T08:00:00.000Z",
      },
    ],
    approval: null,
    agreement: null,
    payment: null,
    project: null,
    events: [
      {
        id: "event-1",
        type: "QUOTATION_SENT",
        summary: "The department sent quotation version 1.",
        entityId: "quote-1",
        createdAt: "2026-10-30T08:00:00.000Z",
        actor: { id: "head-1", fullName: "Dani Head" },
      },
    ],
  }
}

export async function mockWorkflow(
  page: Page,
  workflow: Workflow,
  manager = false,
) {
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "workflow-session"),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === "/api/auth/me")
      return route.fulfill({
        json: {
          user: {
            id: "client-1",
            fullName: "Mara Client",
            email: "client@example.com",
            role: manager ? "STAFF" : "USER",
            isActive: true,
            permissions: ["dashboard:read", "profile:read"],
            headOf: null,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        },
      })
    if (url.pathname === "/api/request-conversations")
      return route.fulfill({
        json: {
          conversations: [
            {
              id: workflow.request.id,
              title: workflow.request.title,
              referenceNumber: workflow.request.referenceNumber,
              updatedAt: "2026-10-30T08:00:00.000Z",
              service: { name: workflow.request.serviceName },
              client: workflow.request.client,
              acceptedDepartment: workflow.request.department,
              lastMessage: null,
            },
          ],
          nextCursor: null,
        },
      })
    if (url.pathname === "/api/request-conversations/request-1")
      return route.fulfill({
        json: {
          conversation: {
            id: workflow.request.id,
            department: workflow.request.department,
            head: { id: "head-1", fullName: "Dani Head" },
            bookings: [
              {
                id: workflow.request.id,
                title: workflow.request.title,
                referenceNumber: workflow.request.referenceNumber,
                status: "UNDER_REVIEW",
                packageName: workflow.request.packageName,
                serviceName: workflow.request.serviceName,
                workflowState: workflow.state,
                previousWorkflowState: workflow.previousState,
                createdAt: "2026-10-30T08:00:00.000Z",
                updatedAt: "2026-10-30T08:00:00.000Z",
              },
            ],
            bookingCount: 1,
          },
          canSend: true,
          messages: [],
          nextCursor: null,
        },
      })
    if (url.pathname.endsWith("/events"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: "event: connected\ndata: {}\n\n",
      })
    if (url.pathname === "/api/request-workflows/request-1")
      return route.fulfill({ json: workflow })
    return route.fulfill({
      status: 404,
      json: { error: "Unknown fixture route" },
    })
  })
}

export async function chooseToolBooking(page: Page) {
  const context = page
    .getByRole("dialog", { name: /choose a booking/ })
    .or(page.getByRole("region", { name: /choose a booking/ }))
  await context.getByRole("radio", { name: /REQ-2026-1001/ }).check()
  await context.getByRole("button", { name: "Continue", exact: true }).click()
}
