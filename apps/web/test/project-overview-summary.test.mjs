import assert from "node:assert/strict"
import test from "node:test"
import {
  getProjectOverviewAttention,
  summarizeProjectOverview,
} from "../src/features/project-workspace/model/project-overview-summary.ts"

const baseRevision = (id, revision, status, authorId, extra = {}) => ({
  id,
  revision,
  status,
  authorId,
  clientVisible: false,
  publishedAt: null,
  unpublishedAt: null,
  supersededAt: null,
  ...extra,
})

const baseDeliverable = (
  id,
  status,
  submissionStatus = null,
  authorId = "staff",
) => ({
  id,
  deliveryStatus: status,
  workflowFileId: submissionStatus ? id + "-file" : null,
  workflowFile: null,
  submissions: submissionStatus
    ? [
        {
          id: id + "-submission",
          version: 1,
          status: submissionStatus,
          submittedAt: "2026-11-15T00:00:00.000Z",
          submittedById: authorId,
          workflowFile: { id: id + "-file" },
        },
      ]
    : [],
})

const note = (id, revisions) => ({ id, revisions })

function project(options = {}) {
  return {
    workstreams: [
      {
        taskCount: 3,
        completedTaskCount: 2,
        plan: {
          phases: [
            {
              tasks: [
                { id: "task-1", status: "DONE" },
                { id: "task-2", status: "DONE" },
                { id: "task-3", status: "IN_PROGRESS" },
              ],
            },
          ],
        },
        milestones: [
          baseDeliverable("sent", "SENT_TO_CLIENT", "SENT_TO_CLIENT"),
          baseDeliverable("approved", "APPROVED", "APPROVED"),
          baseDeliverable("review", "IN_REVIEW", "ESCALATED"),
          baseDeliverable("rejected", "REJECTED", "REJECTED", "actor"),
        ],
        notes: [
          note("revised", [
            baseRevision("r1", 1, "SUBMITTED", "actor", {
              supersededAt: "2026-11-15T00:00:00.000Z",
            }),
            baseRevision("r2", 2, "REVISION_REQUIRED", "actor"),
          ]),
          note("pending", [baseRevision("r3", 1, "SUBMITTED", "staff")]),
          note("published", [
            baseRevision("r4", 1, "APPROVED", "staff", {
              clientVisible: true,
              publishedAt: "2026-11-15T00:00:00.000Z",
            }),
            baseRevision("r5", 2, "APPROVED", "staff", {
              clientVisible: true,
              publishedAt: "2026-11-15T00:00:00.000Z",
            }),
          ]),
        ],
        changeRequests: [
          { id: "request-1", status: "PENDING" },
          { id: "request-2", status: "ACCEPTED" },
        ],
        canReviewRequests: true,
        ...options,
      },
    ],
  }
}

test("overview counts current revisions and client delivery separately from internal approval", () => {
  const summary = summarizeProjectOverview(project())

  assert.deepEqual(summary.tasks, { total: 3, completed: 2 })
  assert.deepEqual(summary.deliverables, {
    available: true,
    total: 4,
    sentToClient: 1,
    pendingReview: 1,
    revisionRequired: 1,
  })
  assert.deepEqual(summary.notes, {
    available: true,
    total: 3,
    awaitingReview: 1,
    published: 1,
  })
  assert.deepEqual(summary.requests, {
    available: true,
    total: 2,
    pending: 1,
    actionable: 1,
  })
})

test("missing Superadmin notes and requests remain unavailable instead of zero", () => {
  const data = project()
  delete data.workstreams[0].notes
  delete data.workstreams[0].changeRequests

  const summary = summarizeProjectOverview(data)
  assert.equal(summary.notes.available, false)
  assert.equal(summary.requests.available, false)
})

test("empty project records do not imply optional datasets were loaded", () => {
  const summary = summarizeProjectOverview({ workstreams: [] })
  assert.equal(summary.deliverables.available, false)
  assert.equal(summary.notes.available, false)
  assert.equal(summary.requests.available, false)
})

test("loaded empty collections are confirmed zero records", () => {
  const summary = summarizeProjectOverview({
    workstreams: [
      {
        taskCount: 0,
        completedTaskCount: 0,
        milestones: [],
        notes: [],
        changeRequests: [],
      },
    ],
  })

  assert.deepEqual(summary.deliverables, {
    available: true,
    total: 0,
    sentToClient: 0,
    pendingReview: 0,
    revisionRequired: 0,
  })
  assert.deepEqual(summary.notes, {
    available: true,
    total: 0,
    awaitingReview: 0,
    published: 0,
  })
  assert.deepEqual(summary.requests, {
    available: true,
    total: 0,
    pending: 0,
    actionable: 0,
  })
})

test("role attention uses the current person's revision and review permissions", () => {
  const staff = getProjectOverviewAttention(project(), "actor", "STAFF")
  const leadData = project({ isTeamLead: true, isDepartmentHead: false })
  leadData.workstreams[0].milestones[2].submissions[0].status = "IN_REVIEW"
  leadData.workstreams[0].milestones[2].submissions[0].submittedById = "staff"
  leadData.workstreams[0].milestones[2].canSendToClient = true
  const lead = getProjectOverviewAttention(leadData, "actor", "STAFF")

  assert.ok(
    staff.items.some((item) => item.label === "Your note needs revision"),
  )
  assert.ok(
    staff.items.some((item) => item.label === "Your deliverable needs changes"),
  )
  assert.ok(
    lead.items.some(
      (item) => item.label === "1 note awaiting Team Lead review",
    ),
  )
  assert.ok(
    lead.items.some((item) => item.label === "1 deliverable ready to send"),
  )
})

const attentionLabels = (data, actorId = "actor") =>
  getProjectOverviewAttention(data, actorId, "STAFF").items.map(
    ({ label }) => label,
  )

test("a Department Head without a Team Lead is told about submitted notes", () => {
  const data = project({ isDepartmentHead: true, hasTeamLead: false })
  data.workstreams[0].milestones[2].submissions[0].status = "IN_REVIEW"
  const labels = attentionLabels(data)
  assert.ok(labels.includes("1 note awaiting your review"))
  assert.ok(!labels.includes("1 deliverable awaiting your review"))

  data.workstreams[0].hasTeamLead = true
  assert.ok(
    !attentionLabels(data).some((label) =>
      label.endsWith("awaiting your review"),
    ),
  )
})

test("a client's revision request reaches the head and the submitter", () => {
  const returned = {
    ...baseDeliverable("sent", "SENT_TO_CLIENT", "SENT_TO_CLIENT", "actor"),
    clientReview: { status: "REVISION_REQUESTED", note: "Darker blue" },
  }
  const data = project({ isDepartmentHead: true, milestones: [returned] })
  assert.equal(summarizeProjectOverview(data).deliverables.revisionRequired, 1)
  assert.ok(
    attentionLabels(data, "head").includes(
      "The client asked for a revision of 1 deliverable",
    ),
  )
  data.workstreams[0].isDepartmentHead = false
  assert.ok(attentionLabels(data).includes("Your deliverable needs changes"))
})

test("attention leaves out rejected notes and ended projects", () => {
  const data = project({ isDepartmentHead: true })
  data.workstreams[0].notes = [
    note("final", [baseRevision("r1", 1, "REJECTED", "actor")]),
  ]
  assert.ok(
    !attentionLabels(data).some((label) => label.includes("need revision")),
  )
  assert.ok(
    attentionLabels(data).includes("1 client request needs your decision"),
  )
  for (const status of ["COMPLETED", "CANCELLED"])
    assert.deepEqual(
      attentionLabels(project({ isDepartmentHead: true, status })),
      [],
    )
})

test("Superadmin oversight is read-only and describes missing datasets", () => {
  const data = project()
  delete data.workstreams[0].notes
  delete data.workstreams[0].changeRequests

  const overview = getProjectOverviewAttention(data, "root", "SUPERADMIN")
  assert.equal(overview.heading, "Project Oversight")
  assert.ok(
    overview.items.some(
      (item) => item.label === "1 internal deliverable review pending",
    ),
  )
  assert.ok(
    overview.items.some(
      (item) => item.label === "Project note review history is unavailable",
    ),
  )
  assert.ok(
    overview.items.some(
      (item) => item.label === "Client request history is unavailable",
    ),
  )
})
