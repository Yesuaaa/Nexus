import "dotenv/config"
import { randomUUID } from "node:crypto"
import { getPrisma } from "../../src/lib/db.js"
import { assertShowcaseRealtimeDisabled } from "./showcase-realtime.js"
import { servicesService } from "../../src/features/services/services.service.js"
import { submitServiceRequest } from "../../src/features/service-requests/service-requests.service.js"
import { acceptInboxRequest } from "../../src/features/request-inbox/request-inbox.service.js"
import { actOnWorkflow } from "../../src/features/request-workflow/workflow.service.js"
import { createProjectWorkspaces } from "../../src/features/project-workspace/workspace-creation.service.js"
import { listProjectWorkspaces } from "../../src/features/project-workspace/workspace-directory.service.js"

const url = URL.parse(process.env.DATABASE_URL || process.env.DIRECT_URL || "")
const production = process.argv.includes("--production")
const projectRef = process.env.PRODUCTION_SUPABASE_PROJECT_REF
const clientEmail = process.env.SEED_CLIENT_EMAIL?.trim()
const staffEmail = process.env.SEED_STAFF_EMAIL?.trim()
if (
  !url ||
  url.protocol !== "postgresql:" ||
  [...url.searchParams.keys()].some((key) => key !== "sslmode")
) {
  throw new Error("Set DATABASE_URL to the intended PostgreSQL database")
}
if (production) {
  const matchesProject =
    projectRef &&
    /^[a-z0-9]{20}$/.test(projectRef) &&
    (url.hostname === `db.${projectRef}.supabase.co` ||
      (url.hostname.endsWith(".pooler.supabase.com") &&
        url.username.endsWith(`.${projectRef}`)))
  if (!matchesProject || url.pathname !== "/postgres") {
    throw new Error("DATABASE_URL must match PRODUCTION_SUPABASE_PROJECT_REF")
  }
  if (!clientEmail || !staffEmail) {
    throw new Error("Set SEED_CLIENT_EMAIL and SEED_STAFF_EMAIL for production")
  }
} else if (
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.pathname !== "/nexus_dev"
) {
  throw new Error("Set DATABASE_URL to the local nexus_dev PostgreSQL database")
}
const db = getPrisma()
if (!db) throw new Error("Database configuration is required")
try {
  const [target] = await db.$queryRaw<
    { name: string }[]
  >`SELECT current_database() AS name`
  if (target?.name !== (production ? "postgres" : "nexus_dev")) {
    throw new Error("Unexpected database")
  }
  if (!production) await db.$transaction(assertShowcaseRealtimeDisabled)
  const department = await db.department.findFirstOrThrow({
    where: {
      ...(production ? {} : { name: "Production" }),
      head: {
        role: "STAFF",
        isActive: true,
        accountDeletedAt: null,
        ...(staffEmail ? { email: staffEmail } : {}),
      },
    },
    select: { id: true, headId: true },
  })
  const head = department.headId
  if (!head) throw new Error("Production department head missing")
  const client = (
    await db.user.findFirstOrThrow({
      where: {
        role: "USER",
        isActive: true,
        accountDeletedAt: null,
        ...(clientEmail ? { email: clientEmail } : {}),
      },
      orderBy: { id: "asc" },
      select: { id: true },
    })
  ).id
  const employee = await db.employee.findFirstOrThrow({
    where: {
      departmentId: department.id,
      status: "ACTIVE",
      user: {
        isActive: true,
        accountDeletedAt: null,
        role: "STAFF",
        ...(production ? { id: head } : {}),
      },
    },
    orderBy: { id: "asc" },
    select: { id: true },
  })
  const name = "Product Photography"
  const service =
    (await db.service.findUnique({ where: { name } })) ??
    (await servicesService.create({
      name,
      description:
        "Studio product photography with edited images for online catalogs and marketing.",
      departmentIds: [department.id],
      isActive: true,
      requiresConsultation: false,
      requiresAgreement: false,
      requiresPayment: false,
      requiresQuotationApproval: false,
    }))
  const receipt = await submitServiceRequest(client, {
    serviceId: service.id,
    packageId: null,
    preferredSpecialistId: null,
    submissionKey: "93bd2749-032b-416b-a958-b46ce97c3132",
    goals: "Prepare product photography for an online catalog.",
    requirements: "Photograph five products and deliver edited images.",
    expectedTimeline: "Four weeks",
    additionalDetails: production
      ? "Product catalog photography booking."
      : "Local development booking.",
  })
  const requestId = receipt.id
  if (!(await db.requestWorkflow.findUnique({ where: { requestId } }))) {
    await acceptInboxRequest(head, requestId)
  }
  const getWorkflow = () =>
    db.requestWorkflow.findUniqueOrThrow({ where: { requestId } })
  async function act(actor: string, body: Record<string, unknown>) {
    const workflow = await getWorkflow()
    await actOnWorkflow(actor, requestId, {
      actionId: randomUUID(),
      expectedVersion: workflow.version,
      ...body,
    })
    console.log(body.type, (await getWorkflow()).state)
  }
  if ((await getWorkflow()).state === "CONSULTATION")
    await act(head, {
      type: "CREATE_QUOTATION",
      scope: "Studio photography and retouching for five products.",
      deliverables: ["Edited product photographs"],
      lineItems: [
        {
          description: "Studio photography package",
          quantity: 1,
          unitPrice: "12000.00",
        },
      ],
      currency: "PHP",
      timeline: "Four weeks",
      paymentTerms: "No commencement payment required.",
      paymentDue: "0.00",
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
    })
  if ((await getWorkflow()).state === "CLIENT_APPROVAL") {
    const quote = await db.workflowQuotation.findFirstOrThrow({
      where: { requestId },
      orderBy: { version: "desc" },
    })
    await act(client, {
      type: "RESPOND_QUOTATION",
      quotationId: quote.id,
      decision: "ACCEPT",
      note: production
        ? "Prior client acceptance confirmed by the seed operator."
        : "Approved for the local catalog project.",
    })
  }
  if ((await getWorkflow()).state === "READY_FOR_ACTIVATION") {
    await act(head, { type: "STAFF_PROJECT", employeeIds: [employee.id] })
    await act(head, {
      type: "ACTIVATE_PROJECT",
      projectName: "Product Catalog Photography",
    })
  }
  if ((await getWorkflow()).state !== "ACTIVE_PROJECT")
    throw Error("Booking is not active: " + (await getWorkflow()).state)
  const existingProject = await db.project.findUniqueOrThrow({
    where: { requestId },
  })
  if (!existingProject.workspaceGroupId)
    await createProjectWorkspaces(head, {
      requestIds: [requestId],
      structure: "SEPARATE",
      templateKeys: { [requestId]: "graphic-design" },
    })
  const project = await db.project.findUniqueOrThrow({
    where: { requestId },
    include: { workspaceGroup: true },
  })
  const listed = (await listProjectWorkspaces(head)).workspaces.some(
    (row) => row.id === project.workspaceGroupId,
  )
  const approval = await db.workflowApproval.findUnique({
    where: { requestId },
  })
  if (!approval || !listed)
    throw new Error("Approved project is missing from Project Workspace")
  console.log(
    JSON.stringify({
      service: name,
      requestId,
      approved: !!approval,
      state: (await getWorkflow()).state,
      project: project.name,
      status: project.status,
      workspace: project.workspaceGroup?.name,
      workspaceId: project.workspaceGroupId,
      listed,
    }),
  )
} finally {
  await db.$disconnect()
}
