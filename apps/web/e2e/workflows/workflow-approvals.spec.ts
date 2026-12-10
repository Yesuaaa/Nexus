import { expect, test, type Page } from "@playwright/test"
import type { Workflow } from "../../src/features/request-workflow/model/workflow"
import { accountFor } from "../regression-support"

function pendingQuotation(): Workflow {
  return {
    request: {
      id: "request-1",
      referenceNumber: "SR-2026-100",
      title: "Business website",
      serviceName: "Website Development",
      packageName: "Business",
      pricingModel: "CUSTOM_QUOTE",
      goals: "Reach customers",
      requirements: "Accessible website",
      expectedTimeline: "Six weeks",
      client: { id: "client", fullName: "Mara Client" },
      department: { id: "design", name: "Design" },
    },
    state: "QUOTATION_PENDING",
    previousState: null,
    version: 5,
    nextAction: "Assigned approver must authorize this quotation.",
    consultationRequired: false,
    quotationApprovalRequired: true,
    checkoutMode: null,
    permissions: {
      manage: false,
      isClient: false,
      approveQuotation: true,
      verifyPayment: false,
    },
    requirements: [],
    consultations: [],
    events: [],
    files: [],
    quotations: [
      {
        id: "quote",
        version: 1,
        status: "PENDING_INTERNAL",
        scope: "An accessible five-page website",
        deliverables: ["Design", "Implementation"],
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
        validUntil: "2099-12-31T23:59:59Z",
        decisionNote: null,
        createdAt: "2026-10-30T09:00:00Z",
      },
    ],
    approval: null,
    agreement: null,
    payment: null,
    project: null,
  }
}

async function mockApprover(page: Page) {
  const workflow = pendingQuotation()
  const actions: Record<string, unknown>[] = []
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "review-session"),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: accountFor("ADMIN") } })
    if (path === "/api/request-workflows/approvals")
      return route.fulfill({
        json: {
          requests: [
            {
              id: workflow.request.id,
              title: workflow.request.title,
              referenceNumber: workflow.request.referenceNumber,
              serviceName: workflow.request.serviceName,
              state: workflow.state,
              awaitingQuotation:
                workflow.quotations[0]!.status === "PENDING_INTERNAL",
              awaitingPayment: false,
            },
          ],
        },
      })
    if (path === "/api/request-workflows/notifications")
      return route.fulfill({
        json: {
          notifications: [
            {
              id: "notice",
              requestId: "request-1",
              summary: "A quotation needs your approval.",
              type: "QUOTATION_INTERNAL_REVIEW",
              entityId: "quote",
              createdAt: "2026-10-30T10:00:00Z",
              readAt: null,
            },
          ],
          unreadCount: 1,
        },
      })
    if (path === "/api/request-workflows/notifications/notice/read")
      return route.fulfill({ json: { ok: true } })
    if (path === "/api/request-workflows/request-1")
      return route.fulfill({ json: workflow })
    if (path === "/api/request-workflows/request-1/actions") {
      const action = request.postDataJSON() as Record<string, unknown>
      actions.push(action)
      workflow.version++
      if (action.type === "APPROVE_QUOTATION") {
        workflow.quotations[0]!.status = "SENT"
        workflow.state = "CLIENT_APPROVAL"
      }
      if (action.type === "RETURN_QUOTATION")
        workflow.quotations[0]!.status = "REVISION_REQUESTED"
      return route.fulfill({ json: workflow })
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } })
  })
  return actions
}

test("a notification takes the assigned approver to the quotation to approve it", async ({
  page,
}) => {
  const actions = await mockApprover(page)
  await page.goto("/workflow-approvals")
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click()
  await page
    .getByRole("menuitem")
    .filter({ hasText: "A quotation needs your approval." })
    .click()
  await expect(page).toHaveURL(/\/workflow-approvals\?request=request-1$/)
  await expect(
    page.getByRole("heading", { name: "Business website", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("An accessible five-page website", { exact: true }),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(
    0,
  )
  const approve = page.getByRole("button", {
    name: "Approve and send quotation",
    exact: true,
  })
  await approve.click()
  await expect.poll(() => actions.length).toBe(1)
  expect(actions[0]).toMatchObject({
    type: "APPROVE_QUOTATION",
    quotationId: "quote",
    expectedVersion: 5,
  })
  await expect(approve).toHaveCount(0)
})

test("an approver returns a quotation with a note on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const actions = await mockApprover(page)
  await page.goto("/workflow-approvals?request=request-1")
  await page
    .getByRole("button", { name: "Return for changes", exact: true })
    .click()
  await page
    .getByLabel("What needs to change?")
    .fill("Split the hosting cost into its own line.")
  await page
    .getByRole("button", { name: "Return quotation", exact: true })
    .click()
  await expect.poll(() => actions.length).toBe(1)
  expect(actions[0]).toMatchObject({
    type: "RETURN_QUOTATION",
    quotationId: "quote",
    note: "Split the hosting cost into its own line.",
    expectedVersion: 5,
  })
  await expect(
    page.getByRole("button", { name: "Approve and send quotation" }),
  ).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test("a department head cannot open the approvals page", async ({ page }) => {
  await mockApprover(page)
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: accountFor("STAFF", { headOf: { id: "design", name: "Design" } }),
      },
    }),
  )
  await page.goto("/workflow-approvals?request=request-1")
  await expect(page).not.toHaveURL(/\/workflow-approvals/)
  await expect(
    page.getByRole("button", { name: "Approve and send quotation" }),
  ).toHaveCount(0)
})
