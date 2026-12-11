import assert from "node:assert/strict"
import test from "node:test"
import {
  awaitsSubmission,
  completionBlocker,
  currentClientFeedback,
  isExpectedFile,
  mergeTaskEdits,
  openClientItems,
} from "../src/features/project-workspace/model/project-editing.ts"
import { mergeShowcaseEdits } from "../src/features/projects/model/showcase-projects.ts"

const plan = (status) => ({ phases: [{ tasks: [{ id: "task", status }] }] })
const sent = (clientReview = null) => ({
  deliveryStatus: "SENT_TO_CLIENT",
  clientReview,
})
const service = (status, options = {}) => ({
  status,
  name: "Website",
  plan: plan("DONE"),
  completionPaymentStatus: "PAID",
  milestones: [sent({ status: "APPROVED" })],
  changeRequests: [],
  ...options,
})

test("staff can submit again when a file was rejected or returned by the client", () => {
  assert.equal(awaitsSubmission({ deliveryStatus: "NOT_SUBMITTED" }), true)
  assert.equal(awaitsSubmission({ deliveryStatus: "REJECTED" }), true)
  assert.equal(awaitsSubmission({ deliveryStatus: "IN_REVIEW" }), false)
  assert.equal(awaitsSubmission(sent()), false)
  assert.equal(awaitsSubmission(sent({ status: "APPROVED" })), false)
  assert.equal(awaitsSubmission(sent({ status: "REVISION_REQUESTED" })), true)
})

test("the client's note stays visible while its replacement is reviewed", () => {
  const review = { status: "REVISION_REQUESTED", note: "Darker blue" }
  assert.equal(currentClientFeedback(sent(review)), "Darker blue")
  assert.equal(
    currentClientFeedback({
      deliveryStatus: "IN_REVIEW",
      clientReview: null,
      submissions: [{ clientReview: null }, { clientReview: review }],
    }),
    "Darker blue",
  )
  // Once the replacement is sent, the old note is answered.
  assert.equal(
    currentClientFeedback({
      ...sent(),
      submissions: [{ clientReview: null }, { clientReview: review }],
    }),
    null,
  )
})

test("cancelled services do not block completing the others", () => {
  const running = service("IN_PROGRESS")
  const cancelled = service("CANCELLED", { plan: plan("NOT_STARTED") })
  assert.equal(completionBlocker([running, cancelled]), null)
  assert.equal(completionBlocker([running, service("COMPLETED")]), null)
  assert.ok(completionBlocker([cancelled]))
  assert.ok(completionBlocker([service("COMPLETED"), cancelled]))
  assert.match(
    completionBlocker([running, service("PLANNED")]),
    /Start every service/,
  )
  assert.match(
    completionBlocker([service("ON_HOLD", { plan: plan("IN_PROGRESS") })]),
    /Finish every project task/,
  )
  assert.match(
    completionBlocker([
      service("IN_PROGRESS", {
        milestones: [sent({ status: "REVISION_REQUESTED" })],
      }),
    ]),
    /revisions they asked for/,
  )
})

test("the completion warning counts what is still open with the client", () => {
  const changeRequests = [
    { status: "PENDING", kind: "CHANGE" },
    { status: "PENDING", kind: "CANCELLATION" },
    { status: "ACCEPTED", kind: "CHANGE" },
  ]
  assert.deepEqual(
    openClientItems([
      service("IN_PROGRESS", {
        changeRequests,
        milestones: [sent(), sent({ status: "APPROVED" })],
      }),
      service("CANCELLED", { changeRequests }),
    ]),
    { changes: 1, cancellations: 1 },
  )
})

test("completion requires full payment and approval of the current deliverable", () => {
  const unreviewed = service("IN_PROGRESS", { milestones: [sent()] })
  assert.match(completionBlocker([unreviewed]), /client must accept/)
  assert.match(
    completionBlocker([
      { ...unreviewed, completionPaymentStatus: "BALANCE_DUE" },
    ]),
    /Website must be paid in full/,
  )
  assert.match(
    completionBlocker([
      service("IN_PROGRESS", { completionPaymentStatus: "AMOUNT_UNKNOWN" }),
    ]),
    /agreed price/,
  )
  assert.match(
    completionBlocker([
      service("IN_PROGRESS", {
        completionPaymentStatus: "INVOICE_BALANCE_DUE",
      }),
    ]),
    /Reconcile outstanding issued invoices/,
  )
  assert.equal(completionBlocker([service("IN_PROGRESS")]), null)
})

test("a file is compared with the expected type only when that type is known", () => {
  assert.equal(isExpectedFile("PDF", "Report.PDF"), true)
  assert.equal(isExpectedFile("PDF", "report.png"), false)
  assert.equal(isExpectedFile("Image", "cover.jpeg"), true)
  assert.equal(isExpectedFile("Signed contract", "scan.png"), true)
  assert.equal(isExpectedFile(null, "scan.png"), true)
})

test("saving a task keeps newer changes to fields the person left alone", () => {
  const opened = {
    id: "task",
    title: "Draft",
    role: "Designer",
    status: "NOT_STARTED",
    dueDate: "2026-12-01",
  }
  const latest = { ...opened, status: "DONE", employeeId: "employee-1" }
  assert.deepEqual(
    mergeTaskEdits(latest, opened, { ...opened, title: "New" }),
    {
      ...latest,
      title: "New",
    },
  )
  assert.equal(
    mergeTaskEdits(latest, opened, { ...opened, dueDate: undefined }).dueDate,
    undefined,
  )
})

test("a showcase conflict keeps typed edits and takes the rest from the latest version", () => {
  const opened = {
    id: "entry",
    version: 3,
    position: 1,
    slug: "studio",
    name: "Studio",
    client: "Demo",
    type: "Branding",
    year: 2026,
    description: "Old text",
    image: "/landing/a.webp",
    galleryLayout: "two-wide-left",
    additionalImages: ["/landing/b.webp"],
    published: false,
    featured: false,
    fictional: true,
    archivedAt: null,
  }
  const latest = {
    ...opened,
    version: 5,
    position: 4,
    client: "Demo Studio",
    published: true,
    image: "/landing/c.webp",
  }
  const typed = { ...opened, description: "New text" }
  assert.deepEqual(mergeShowcaseEdits(opened, typed, latest), {
    ...latest,
    description: "New text",
  })
  // A changed gallery is kept whole, so its layout and images still match.
  const gallery = {
    image: opened.image,
    galleryLayout: "two-wide-left",
    additionalImages: ["data:image/webp;base64,AAAA"],
  }
  assert.deepEqual(
    mergeShowcaseEdits(opened, { ...opened, ...gallery }, latest),
    {
      ...latest,
      ...gallery,
    },
  )
})
