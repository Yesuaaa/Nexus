import "dotenv/config"
import { createHash, randomUUID } from "node:crypto"
import { once } from "node:events"
import { createApp } from "../../src/app.js"
import {
  issueSession,
  authService,
} from "../../src/features/auth/auth.service.js"
import { createAttendanceManagement } from "../../src/features/attendance/attendance.management.js"
import {
  createInternalConversation,
  sendInternalMessage,
} from "../../src/features/internal-conversations/internal-conversations.service.js"
import { getPrisma } from "../../src/lib/db.js"
import { assertDevSeedTarget } from "./dev-accounts.js"
import { hashPassword } from "../../src/features/auth/auth.password.js"
import { makeWorkPlan } from "../../src/features/project-workspace/templates.js"
import { createLeaveService } from "../../src/features/leave/leave.service.js"
import { payrollService } from "../../src/features/payroll/payroll.service.js"
import { payrollRunsService } from "../../src/features/payroll/payroll-runs.service.js"
import type {
  Prisma,
  ProjectStatus,
  RequestWorkflowState,
  ServiceRequestStatus,
} from "../../src/generated/prisma/client.js"

// Local fixtures only: never run this against Supabase or a deployed database.
assertDevSeedTarget(process.env)
const prisma = getPrisma()
if (!prisma) throw new Error("Local database configuration is required")
const today = new Date(
  `${new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila" }).format(new Date())}T00:00:00Z`,
)
const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000)
const dateText = (date: Date) => date.toISOString().slice(0, 10)
const monthStart = new Date(
  Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1),
)
const currentMonth = new Date(
  Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1),
)

try {
  const head = await prisma.user.findUniqueOrThrow({
    where: { email: "head@nexus.test" },
  })
  const staff = await prisma.user.findUniqueOrThrow({
    where: { email: "staff@nexus.test" },
  })
  const admin = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@nexus.test" },
  })
  const client = await prisma.user.findUniqueOrThrow({
    where: { email: "client@nexus.test" },
  })
  const department = await prisma.department.findUniqueOrThrow({
    where: { name: "Development" },
  })
  const auth = { user: admin, sessionId: "demo-ui-seed-session" }
  const password = process.env.DEV_SEED_PASSWORD
  if (!password) throw new Error("DEV_SEED_PASSWORD is required")
  const passwordHash = await hashPassword(password)

  await prisma.$transaction(async (tx) => {
    const team = await tx.team.upsert({
      where: {
        departmentId_name: {
          departmentId: department.id,
          name: "Creative Delivery",
        },
      },
      update: {},
      create: {
        name: "Creative Delivery",
        departmentId: department.id,
        description: "Local demo delivery team",
        leadId: staff.id,
      },
    })
    for (const user of [head, staff]) {
      const employee = await tx.employee.findUniqueOrThrow({
        where: { userId: user.id },
      })
      if (employee.departmentId && employee.departmentId !== department.id)
        continue
      await tx.user.update({
        where: { id: user.id },
        data: {
          departmentId: department.id,
          ...(user.id === staff.id ? { teamId: team.id } : {}),
        },
      })
      await tx.employee.update({
        where: { id: employee.id },
        data: {
          departmentId: department.id,
          ...(user.id === staff.id ? { teamId: team.id } : {}),
          ...(!employee.startDate ? { startDate: monthStart } : {}),
          ...(!employee.position
            ? {
                position:
                  user.id === head.id
                    ? "Department Head"
                    : "Creative Specialist",
              }
            : {}),
          profileBio:
            employee.profileBio ||
            "Local sample specialist helping clients plan and deliver creative projects.",
          profileSpecialties: employee.profileSpecialties.length
            ? employee.profileSpecialties
            : ["Design", "Web Development", "Campaign Planning"],
        },
      })
    }
    for (const [index, fullName] of [
      "Maya Flores",
      "Daniel Reyes",
      "Sofia Cruz",
    ].entries()) {
      await tx.user.upsert({
        where: { email: `demo.client.${index + 1}@nexus.test` },
        update: {},
        create: {
          email: `demo.client.${index + 1}@nexus.test`,
          fullName,
          contactNumber: `0917000000${index}`,
          role: "USER",
          passwordHash,
        },
      })
    }
  })
  console.log("Demo team, specialist profiles and additional clients ready")

  const primaryStaff = await prisma.employee.findUniqueOrThrow({
    where: { userId: staff.id },
  })
  const services = await prisma.service.findMany({ orderBy: { name: "asc" } })
  if (!services.length) throw new Error("Run db:seed:services first")
  for (const [index, service] of services.entries()) {
    await prisma.$transaction(async (tx) => {
      const price = await tx.pricingTemplate.upsert({
        where: { name: `Demo ${service.name} Pricing` },
        update: {},
        create: {
          name: `Demo ${service.name} Pricing`,
          pricingModel: index % 3 === 0 ? "RECURRING" : "FIXED",
          amount: 5000 + index * 1500,
          currency: "PHP",
          billingInterval: index % 3 === 0 ? "MONTHLY" : null,
        },
      })
      if (!service.pricingTemplateId)
        await tx.service.update({
          where: { id: service.id },
          data: {
            pricingTemplateId: price.id,
            departments: { connect: { id: department.id } },
            clientRequirements: [
              "Project brief",
              "Brand guidelines",
              "Preferred timeline",
            ],
          },
        })
      for (const [tier, name] of [
        "Essential",
        "Professional",
        "Premium",
      ].entries()) {
        await tx.servicePackage.upsert({
          where: { serviceId_name: { serviceId: service.id, name } },
          update: {},
          create: {
            serviceId: service.id,
            name,
            description: `${name} support for ${service.name.toLowerCase()}. Sample offering for local UI testing.`,
            includedFeatures: [
              "Discovery and planning",
              "Creative delivery",
              `${tier + 1} review rounds`,
            ],
            pricingModel: "FIXED",
            amount: (5000 + index * 1500) * (tier + 1),
            displayOrder: tier,
            isRecommended: tier === 1,
          },
        })
      }
      if (
        !(await tx.serviceBenefit.count({ where: { serviceId: service.id } }))
      )
        await tx.serviceBenefit.createMany({
          data: [
            {
              serviceId: service.id,
              title: "Clear delivery plan",
              description:
                "A practical scope and timeline agreed with your team.",
              displayOrder: 0,
            },
            {
              serviceId: service.id,
              title: "Specialist support",
              description:
                "Collaborate with a dedicated specialist throughout delivery.",
              displayOrder: 1,
            },
          ],
        })
      const inquiryId = `demo-ui-inquiry-${index}`
      if (!(await tx.serviceInquiry.findUnique({ where: { id: inquiryId } })))
        await tx.serviceInquiry.create({
          data: {
            id: inquiryId,
            serviceId: service.id,
            fullName: ["Maya Flores", "Daniel Reyes", "Sofia Cruz"][index % 3],
            email: `visitor.${index + 1}@nexus.test`,
            contactNumber: "09171234567",
            subject: `Interested in ${service.name}`,
            message:
              "This is a local sample inquiry. Please share your availability and service options.",
            submissionKey: randomUUID(),
            fingerprint: createHash("sha256").update(inquiryId).digest("hex"),
            status:
              index % 3 === 0
                ? "PENDING"
                : index % 3 === 1
                  ? "CONTACTED"
                  : "CLOSED",
            ...(index % 3
              ? {
                  reviewedById: admin.id,
                  reviewedAt: day(-1),
                  internalNote: "Demo inquiry reviewed for UI testing.",
                }
              : {}),
          },
        })
    })
  }
  console.log("Pricing, packages, benefits and public service inquiries ready")

  const scenarios: {
    status: ServiceRequestStatus
    state?: RequestWorkflowState
    project?: ProjectStatus
  }[] = [
    { status: "SUBMITTED" },
    { status: "SUBMITTED" },
    { status: "UNDER_REVIEW", state: "CONSULTATION" },
    { status: "AWAITING_CLIENT_INFO", state: "CONSULTATION" },
    { status: "READY_FOR_QUOTATION", state: "CLIENT_APPROVAL" },
    { status: "UNDER_REVIEW", state: "AGREEMENT_PAYMENT_PENDING" },
    { status: "ACTIVATED", state: "ACTIVE_PROJECT", project: "IN_PROGRESS" },
    { status: "ACTIVATED", state: "ACTIVE_PROJECT", project: "PLANNED" },
    { status: "ACTIVATED", state: "ON_HOLD", project: "ON_HOLD" },
    { status: "CONCLUDED", state: "ACTIVE_PROJECT", project: "COMPLETED" },
    { status: "CANCELLED", state: "CANCELLED" },
    { status: "CLOSED", state: "DECLINED" },
  ]
  for (const [index, scenario] of scenarios.entries()) {
    const requestId = `demo-ui-request-${index}`
    if (await prisma.serviceRequest.findUnique({ where: { id: requestId } }))
      continue
    const service = services[index % services.length]
    const selectedPackage = await prisma.servicePackage.findFirstOrThrow({
      where: { serviceId: service.id },
      orderBy: { displayOrder: "asc" },
    })
    await prisma.$transaction(
      async (tx) => {
        const accepted = Boolean(
          scenario.state && !["CANCELLED", "DECLINED"].includes(scenario.state),
        )
        const conversation = accepted
          ? await tx.requestConversation.upsert({
              where: {
                clientId_departmentId: {
                  clientId: client.id,
                  departmentId: department.id,
                },
              },
              update: {},
              create: { clientId: client.id, departmentId: department.id },
            })
          : null
        const amount = 5000 + index * 1500
        await tx.serviceRequest.create({
          data: {
            id: requestId,
            referenceNumber: `DEMO-UI-${String(index + 1).padStart(4, "0")}`,
            clientId: client.id,
            serviceId: service.id,
            packageId: selectedPackage.id,
            packageName: selectedPackage.name,
            title: `Demo ${service.name}`,
            description:
              "Sample local booking for exploring request details and workflow actions.",
            projectGoals:
              "Improve the brand experience and launch a coordinated client campaign.",
            projectRequirements:
              "Use the supplied brand guidelines and provide a clear delivery schedule.",
            expectedTimeline: "Four weeks",
            preferredSpecialistId: primaryStaff.id,
            preferredSpecialistName: primaryStaff.fullName,
            status: scenario.status,
            createdAt: day(-14 + index),
            ...(accepted
              ? {
                  acceptedDepartmentId: department.id,
                  acceptedById: head.id,
                  acceptedAt: day(-7),
                  conversationId: conversation?.id,
                }
              : {}),
            pricingModel: "FIXED",
            currency: "PHP",
            quotedPrice: scenario.state ? amount : null,
            ...(scenario.project ? { agreedPrice: amount } : {}),
          },
        })
        if (!scenario.state) return
        await tx.requestWorkflow.create({
          data: {
            requestId,
            state: scenario.state,
            consultationRequired: false,
            agreementRequired: true,
            paymentRequired: true,
            paymentVerifierId: head.id,
            requirements: {
              create: {
                title: "Brand guidelines",
                details: "Share your brand palette and project brief.",
                status: scenario.project ? "COMPLETED" : "REQUESTED",
                ...(scenario.project
                  ? {
                      submission:
                        "Demo brand guidelines supplied and reviewed.",
                    }
                  : {}),
              },
            },
          },
        })
        const quotationNeeded = [
          "CLIENT_APPROVAL",
          "AGREEMENT_PAYMENT_PENDING",
          "ACTIVE_PROJECT",
          "ON_HOLD",
        ].includes(scenario.state)
        let quotationId: string | undefined
        if (quotationNeeded) {
          const approved = scenario.state !== "CLIENT_APPROVAL"
          const quotation = await tx.workflowQuotation.create({
            data: {
              requestId,
              version: 1,
              status: approved ? "ACCEPTED" : "SENT",
              scope:
                "Local demo scope covering discovery, delivery, and client review.",
              deliverables: [
                "Discovery brief",
                "Creative draft",
                "Final delivery",
              ],
              lineItems: [
                {
                  description: service.name,
                  quantity: 1,
                  unitPrice: amount,
                  total: amount,
                },
              ],
              total: amount,
              currency: "PHP",
              timeline: "Four weeks",
              paymentTerms: "Full demo payment before activation",
              paymentDue: amount,
              validUntil: day(30),
              createdById: head.id,
              publishedAt: day(-6),
            },
          })
          quotationId = quotation.id
          if (approved)
            await tx.workflowApproval.create({
              data: {
                requestId,
                quotationId: quotation.id,
                amount,
                currency: "PHP",
                approvedById: client.id,
                approvedAt: day(-5),
              },
            })
          await tx.workflowAgreement.create({
            data: {
              requestId,
              mandatory: true,
              status: scenario.project ? "APPROVED" : "PENDING",
              ...(scenario.project
                ? { reviewedById: head.id, reviewedAt: day(-4) }
                : {}),
            },
          })
          await tx.workflowPayment.create({
            data: {
              requestId,
              mandatory: true,
              amount,
              currency: "PHP",
              status: scenario.project ? "VERIFIED" : "PENDING",
              ...(scenario.project
                ? {
                    verifiedById: head.id,
                    verifiedAt: day(-4),
                    reference: "LOCAL-DEMO-NO-REAL-PAYMENT",
                  }
                : {}),
            },
          })
        }
        const event = await tx.workflowEvent.create({
          data: {
            requestId,
            actorId: head.id,
            type: "DEMO_CREATED",
            summary:
              "Local demonstration record created for UI testing. No real booking or payment.",
            createdAt: day(-3),
          },
        })
        await tx.workflowNotification.create({
          data: { userId: client.id, requestId, eventId: event.id },
        })
        if (conversation)
          for (const [messageIndex, body] of [
            "Welcome! We have received your project brief and will help plan the next steps.",
            "Thank you. Please keep me updated on the delivery schedule.",
          ].entries()) {
            await tx.serviceRequestMessage.create({
              data: {
                conversationId: conversation.id,
                requestId,
                senderId: messageIndex ? client.id : head.id,
                clientMessageId: randomUUID(),
                body,
                createdAt: new Date(
                  day(-2).getTime() + (index * 2 + messageIndex) * 60000,
                ),
              },
            })
          }
        if (!scenario.project) return
        const group = await tx.projectWorkspaceGroup.create({
          data: {
            id: `demo-ui-workspace-${index}`,
            name: `Demo ${service.name}`,
            structure: "SEPARATE",
            clientId: client.id,
            createdById: head.id,
          },
        })
        const plan = makeWorkPlan("website-development")
        for (const [taskIndex, task] of plan.phases
          .flatMap((phase) => phase.tasks)
          .entries()) {
          task.status =
            scenario.project === "COMPLETED" || taskIndex === 0
              ? "DONE"
              : taskIndex === 1
                ? "IN_PROGRESS"
                : "NOT_STARTED"
          task.employeeId = primaryStaff.id
          task.dueDate = dateText(day(7 + taskIndex))
        }
        const project = await tx.project.create({
          data: {
            id: `demo-ui-project-${index}`,
            name: `Demo ${service.name}`,
            clientId: client.id,
            requestId,
            quotationId,
            workspaceGroupId: group.id,
            status: scenario.project,
            startDate: day(-7),
            templateKey: "website-development",
            description:
              "Local sample project with staffing, tasks, milestones, and client collaboration.",
            workPlan: plan as Prisma.InputJsonValue,
            staff: {
              create: {
                employeeId: primaryStaff.id,
                approvedById: head.id,
                weeklyHours: 8,
                isTeamLead: true,
                allocationStart: day(-7),
                allocationEnd: day(30),
              },
            },
          },
        })
        for (const [order, title] of [
          "Discovery brief",
          "Creative draft",
          "Final delivery",
        ].entries()) {
          const delivered = scenario.project === "COMPLETED" || order === 0
          const fileData = Buffer.from(
            `Local demo deliverable: ${title}\nService: ${service.name}\nFor UI testing only.\n`,
          )
          const file = delivered
            ? await tx.workflowFile.create({
                data: {
                  requestId,
                  uploaderId: staff.id,
                  uploadId: randomUUID(),
                  name: `demo-${order + 1}.txt`,
                  mimeType: "text/plain",
                  size: fileData.length,
                  sha256: createHash("sha256").update(fileData).digest("hex"),
                  data: fileData,
                  clientVisible: true,
                },
              })
            : null
          await tx.projectMilestone.create({
            data: {
              projectId: project.id,
              title,
              displayOrder: order,
              description: `Sample ${title.toLowerCase()} for review.`,
              deliveryStatus: delivered ? "SENT_TO_CLIENT" : "NOT_SUBMITTED",
              workflowFileId: file?.id,
              ...(delivered
                ? {
                    reviewedById: head.id,
                    reviewedAt: day(-2),
                    sentToClientById: head.id,
                    sentToClientAt: day(-1),
                  }
                : {}),
              ...(scenario.project === "COMPLETED"
                ? {
                    completedAt: day(-1),
                    clientReviews: {
                      create: {
                        clientId: client.id,
                        workflowFileId: file?.id,
                        status: "APPROVED",
                        note: "Demo deliverable approved.",
                      },
                    },
                  }
                : {}),
            },
          })
        }
        await tx.projectMessage.create({
          data: {
            projectId: project.id,
            senderId: staff.id,
            clientMessageId: randomUUID(),
            body: "The discovery brief is ready. Please review the deliverables tab and share your feedback.",
            clientVisible: true,
          },
        })
      },
      { timeout: 30000 },
    )
  }
  console.log("Twelve client requests and four staffed projects ready")

  const conversation = await prisma.requestConversation.findUnique({
    where: {
      clientId_departmentId: {
        clientId: client.id,
        departmentId: department.id,
      },
    },
  })
  if (
    conversation &&
    !(await prisma.conversationMeeting.findUnique({
      where: { id: "demo-ui-meeting" },
    }))
  )
    await prisma.conversationMeeting.create({
      data: {
        id: "demo-ui-meeting",
        conversationId: conversation.id,
        clientActionId: randomUUID(),
        startsAt: new Date(day(2).getTime() + 2 * 3600000),
        endsAt: new Date(day(2).getTime() + 3 * 3600000),
        location: "Demo video consultation",
        notes: "Sample calendar meeting. No external invitation is sent.",
        bookings: { create: { bookingId: "demo-ui-request-2" } },
      },
    })

  const employees = await prisma.employee.findMany({
    where: {
      user: {
        is: {
          OR: [
            { email: { endsWith: "@example.com" } },
            { email: { in: [staff.email, head.email] } },
          ],
        },
      },
    },
    orderBy: { employeeId: "asc" },
  })
  const policy = await prisma.attendancePolicy.upsert({
    where: { id: "demo-ui-attendance-policy" },
    update: {},
    create: {
      id: "demo-ui-attendance-policy",
      name: "Demo weekday attendance",
      timeZone: "Asia/Manila",
      days: {
        create: Array.from({ length: 7 }, (_, weekday) => ({
          weekday,
          isWorkingDay: weekday > 0 && weekday < 6,
          requiredMinutes: weekday > 0 && weekday < 6 ? 480 : 0,
        })),
      },
    },
  })
  for (const [index, employee] of employees.entries()) {
    const existing = await prisma.attendancePolicyAssignment.findFirst({
      where: {
        employeeId: employee.id,
        cancelledAt: null,
        OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: monthStart } }],
      },
    })
    if (!existing)
      await prisma.attendancePolicyAssignment.create({
        data: {
          id: `demo-ui-assignment-${employee.id}`,
          employeeId: employee.id,
          policyId: policy.id,
          effectiveFrom: monthStart,
        },
      })
    const week = new Date(today)
    week.setUTCDate(week.getUTCDate() - ((week.getUTCDay() + 6) % 7))
    await prisma.workloadCapacity.upsert({
      where: {
        employeeId_week: { employeeId: employee.id, week: dateText(week) },
      },
      update: {},
      create: {
        employeeId: employee.id,
        week: dateText(week),
        scheduledHours: 40,
        timeOffHours: 0,
        updatedById: head.id,
      },
    })
    if (
      !(await prisma.employeeCompensation.count({
        where: { employeeId: employee.id },
      }))
    )
      await payrollService.createCompensationVersion(auth, employee.id, {
        payType: "MONTHLY",
        baseRate: String(22000 + index * 1500),
        currency: "PHP",
        effectiveFrom: monthStart,
        changeReason: "Local demo compensation for UI testing",
        components: [
          { type: "ALLOWANCE", name: "Transport allowance", amount: "1500" },
        ],
      })
    if (employee.startDate === null)
      await prisma.employee.update({
        where: { id: employee.id },
        data: { startDate: monthStart },
      })
    const firstOffset = Math.round(
      (monthStart.getTime() - today.getTime()) / 86_400_000,
    )
    for (let offset = firstOffset; offset < 0; offset++) {
      const date = day(offset)
      if ([0, 6].includes(date.getUTCDay())) continue
      const sessionId = `demo-ui-session-${employee.id}-${dateText(date)}`
      if (
        await prisma.attendanceWorkSession.findUnique({
          where: { id: sessionId },
        })
      )
        continue
      const assigned = await prisma.attendancePolicyAssignment.findFirst({
        where: {
          employeeId: employee.id,
          effectiveFrom: { lte: date },
          cancelledAt: null,
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: date } }],
        },
      })
      if (!assigned) continue
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.attendance_reason', ${"Local demo completed time log"}, true)`
        const starts = new Date(`${dateText(date)}T09:00:00+08:00`)
        const ends = new Date(`${dateText(date)}T18:00:00+08:00`)
        await tx.attendanceWorkSession.create({
          data: {
            id: sessionId,
            employeeId: employee.id,
            startedAt: starts,
            endedAt: ends,
            breaks: {
              create: {
                startedAt: new Date(`${dateText(date)}T12:00:00+08:00`),
                endedAt: new Date(`${dateText(date)}T13:00:00+08:00`),
              },
            },
          },
        })
      })
    }
  }
  console.log(
    "Employee compensation, attendance policies, time logs and weekly capacity ready",
  )

  const leave = createLeaveService()
  for (const [index, employee] of employees.slice(0, 3).entries()) {
    if (!employee.userId) continue
    const reason = `[Demo UI] ${["Family appointment", "Planned vacation", "Personal commitment"][index]}`
    if (
      await prisma.leaveRequest.findFirst({
        where: { requestedById: employee.userId, reason },
      })
    )
      continue
    const starts = day(7 + index * 3)
    while ([0, 6].includes(starts.getUTCDay()))
      starts.setUTCDate(starts.getUTCDate() + 1)
    const result = await leave.submit(employee.userId, {
      requestKey: randomUUID(),
      type: "ANNUAL",
      reason,
      startDate: dateText(starts),
      endDate: dateText(starts),
    })
    if (index === 1)
      await leave.act(admin.id, result.request.id, "APPROVE", {
        actionId: randomUUID(),
        expectedVersion: result.request.version,
        note: "Demo planned leave approved for UI testing",
      })
    if (index === 2)
      await leave.act(admin.id, result.request.id, "REJECT", {
        actionId: randomUUID(),
        expectedVersion: result.request.version,
        note: "Demo request declined to show the rejected state",
      })
  }
  if (!(await prisma.payrollConfiguration.count()))
    await payrollService.createPayrollConfiguration(auth, {
      frequency: "MONTHLY",
      firstCutoffDay: null,
      currency: "PHP",
      effectiveFrom: monthStart,
      changeReason: "Local demo monthly payroll configuration",
      expectedLatestId: null,
    })
  await payrollRunsService.generatePeriods(auth, today.getUTCFullYear())
  const periods = await prisma.payrollPeriod.findMany({
    where: { startDate: { in: [monthStart, currentMonth] } },
    orderBy: { startDate: "asc" },
  })
  for (const period of periods) {
    const existingRun = await prisma.payrollRun.findUnique({
      where: { periodId: period.id },
    })
    const runId =
      existingRun?.id ??
      (await payrollRunsService.createRun(auth, period.id)).id
    const latest = await prisma.payrollRunCalculation.findFirst({
      where: { runId },
      orderBy: { revision: "desc" },
    })
    const demoConfig = await prisma.payrollConfiguration.findUniqueOrThrow({
      where: { id: period.configurationId },
    })
    if (
      period.startDate < currentMonth &&
      demoConfig.changeReason === "Local demo monthly payroll configuration" &&
      (!existingRun ||
        existingRun.status === "DRAFT" ||
        existingRun.status === "CALCULATED") &&
      latest?.status !== "COMPLETE"
    ) {
      await payrollRunsService.calculateRun(auth, runId)
    }
  }
  console.log("Leave examples and draft/calculated payroll runs ready")

  const management = createAttendanceManagement(() => new Date())
  for (const [index, user] of [staff, head].entries()) {
    const reason = "[Demo UI] Missing early morning work session"
    const employee = await prisma.employee.findUniqueOrThrow({
      where: { userId: user.id },
    })
    if (
      !(await prisma.attendanceAdjustment.findFirst({
        where: { employeeId: employee.id, reason },
      }))
    )
      await management.requestAdjustment(user.id, {
        requestKey: randomUUID(),
        reason,
        startedAt: dateText(day(-1)) + "T07:00:00+08:00",
        endedAt: dateText(day(-1)) + "T08:00:00+08:00",
      })
    const leaveReason = "[Demo UI] Planned personal day for local staff"
    if (
      !(await prisma.leaveRequest.findFirst({
        where: { requestedById: user.id, reason: leaveReason },
      }))
    ) {
      const leaveDate = day(14 + index)
      while ([0, 6].includes(leaveDate.getUTCDay()))
        leaveDate.setUTCDate(leaveDate.getUTCDate() + 1)
      await leave.submit(user.id, {
        requestKey: randomUUID(),
        type: "ANNUAL",
        reason: leaveReason,
        startDate: dateText(leaveDate),
        endDate: dateText(leaveDate),
      })
    }
    await prisma.payrollEmployeeRequest.upsert({
      where: { id: "demo-ui-payroll-request-" + index },
      update: {},
      create: {
        id: "demo-ui-payroll-request-" + index,
        employeeId: employee.id,
        type: "MISSING_PAYSLIP",
        status: index ? "IN_REVIEW" : "OPEN",
        createdBy: user.id,
        messages: {
          create: {
            actorId: user.id,
            isAdmin: false,
            body: "[Demo] Please help me locate my previous payslip. This is a sample support request.",
          },
        },
      },
    })
  }
  const internal = await createInternalConversation(head.id, staff.id)
  if (
    !(await prisma.internalMessage.findFirst({
      where: { conversationId: internal.id },
    }))
  )
    await sendInternalMessage(
      head.id,
      internal.id,
      "[Demo] Please review the project brief and share your delivery plan.",
      randomUUID(),
    )
  await prisma.specialistPortfolioProject.upsert({
    where: { id: "demo-ui-portfolio" },
    update: {},
    create: {
      id: "demo-ui-portfolio",
      employeeId: primaryStaff.id,
      title: "Demo brand launch",
      summary: "Sample portfolio entry for exploring specialist profiles.",
      contribution: "Design and delivery planning",
      isPublished: true,
    },
  })
  await prisma.projectChangeRequest.upsert({
    where: { id: "demo-ui-project-change" },
    update: {},
    create: {
      id: "demo-ui-project-change",
      projectId: "demo-ui-project-6",
      requestedById: client.id,
      details:
        "[Demo] Please add a short handover guide to the final delivery.",
    },
  })
  console.log(
    "Staff correction queues, leave requests, internal chat and payroll support requests ready",
  )

  const superadmin = await prisma.user.findUniqueOrThrow({
    where: { email: "superadmin@nexus.test" },
  })
  const demoRuns = await prisma.payrollRun.findMany({
    where: {
      period: {
        startDate: monthStart,
        configuration: {
          changeReason: "Local demo monthly payroll configuration",
        },
      },
    },
    include: { calculations: { orderBy: { revision: "desc" }, take: 1 } },
  })
  for (const run of demoRuns) {
    const revision = run.calculations[0]
    if (!revision || revision.status !== "COMPLETE") continue
    if (run.status === "CALCULATED")
      await payrollRunsService.transitionApproval(
        auth,
        run.id,
        revision.id,
        "submit",
      )
    const current = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    if (current.status === "PENDING_APPROVAL")
      await payrollRunsService.transitionApproval(
        { user: superadmin, sessionId: "demo-ui-approver-session" },
        run.id,
        revision.id,
        "approve",
      )
  }
  const server = createApp().listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const address = server.address()
    if (!address || typeof address === "string")
      throw new Error("Cannot open local verification server")
    const origin = "http://127.0.0.1:" + address.port
    const adminSession = await issueSession(admin, "Local demo seed")
    for (const run of demoRuns) {
      const current = await prisma.payrollRun.findUniqueOrThrow({
        where: { id: run.id },
      })
      if (current.status !== "APPROVED") continue
      for (const action of ["generate", "publish"]) {
        const response = await fetch(
          origin + "/api/payroll/runs/" + run.id + "/" + action + "-payslips",
          {
            method: "POST",
            headers: { Authorization: "Bearer " + adminSession.token },
          },
        )
        if (!response.ok)
          throw new Error(
            "Local payslip " + action + " failed: " + (await response.text()),
          )
      }
    }
    const clientSession = await issueSession(client, "Local demo seed")
    for (const route of ["/api/client/service-requests", "/api/projects/"]) {
      const response = await fetch(origin + route, {
        headers: { Authorization: "Bearer " + clientSession.token },
      })
      if (!response.ok)
        throw new Error(
          "Client data read failed: " + route + " " + (await response.text()),
        )
      console.log(
        "Verified client access: " + route + " (HTTP " + response.status + ")",
      )
    }
    for (const user of [admin, client]) {
      const sessions = await prisma.session.findMany({
        where: { userId: user.id, userAgent: "Local demo seed" },
      })
      for (const session of sessions) await authService.logout(session.id)
    }
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  }
  console.log(
    "Local UI dataset complete. Existing login passwords were preserved.",
  )
} finally {
  await prisma.$disconnect()
}
