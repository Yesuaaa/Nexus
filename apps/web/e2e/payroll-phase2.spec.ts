import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

test("Admin records a contractual employee loan and stops payroll repayment on mobile", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.setViewportSize({ width: 390, height: 840 })
  await mockPayroll(page, [])
  let loan: Record<string, unknown> | null = null
  const changes: Record<string, unknown>[] = []
  await page.route(
    "**/api/payroll/compensation/employee-payroll-1/loans**",
    (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { rows: loan ? [loan] : [] } })
      const input = route.request().postDataJSON()
      if (new URL(route.request().url()).pathname.endsWith("/changes")) {
        if (!input.confirmed)
          return route.fulfill({
            status: 400,
            json: {
              error:
                "Confirm the supporting evidence and payroll authorization.",
            },
          })
        changes.push({
          ...input,
          id: `change-${changes.length}`,
          balanceAdjustment: "0.00",
        })
        loan = { ...loan, changes, reserved: "0.00" }
        return route.fulfill({ status: 201, json: changes.at(-1) })
      }
      if (new URL(route.request().url()).pathname.endsWith("/stop")) {
        loan = {
          ...loan,
          stop: { effectiveFrom: "2026-05-01", reason: input.reason },
        }
        return route.fulfill({
          status: 201,
          json: { effectiveFrom: "2026-05-01" },
        })
      }
      expect(input).toMatchObject({
        kind: "COMPANY_ISSUED",
        principal: "600.00",
        contractualInterest: "0.00",
        authorizationReference: "AUTH-01",
        allowPartial: true,
        installments: [{ dueDate: "2026-05-10", amount: "600.00" }],
      })
      loan = {
        ...input,
        id: "employee-loan-fixture",
        stop: null,
        totalRepayment: "600.00",
        outstanding: "600.00",
        remainingInstallments: 1,
        installments: [
          {
            ...input.installments[0],
            id: "loan-row",
            collected: "0.00",
            outstanding: "600.00",
            deduction: {
              approved: "400.00",
              component: { item: { calculationId: "mock-approved-revision" } },
              evidence: [],
            },
          },
        ],
      }
      return route.fulfill({ status: 201, json: loan })
    },
  )
  await page.goto("/module/payroll/compensation")
  await page
    .getByRole("button", { name: "View compensation for Ana Payroll" })
    .click()
  await page.getByRole("tab", { name: "Employee loans" }).click()
  await page.getByRole("button", { name: "Add employee loan" }).click()
  await page.getByRole("combobox", { name: "Loan classification" }).click()
  await page.getByRole("option", { name: "Company-issued" }).click()
  for (const [field, value] of [
    ["Lender", "Converyn"],
    ["Loan reference", "LOAN-01"],
    ["Agreement or official schedule", "AGR-01"],
    ["Authorization reference", "AUTH-01"],
    ["Authorization starts", "2026-05-01"],
    ["Authorization ends", "2026-05-31"],
    ["Principal (PHP)", "600.00"],
    ["Installment 1 date", "2026-05-10"],
    ["Installment 1 amount (PHP)", "600.00"],
  ])
    await page.getByLabel(field, { exact: true }).fill(value)
  await page
    .getByRole("checkbox", {
      name: "Agreement permits partial payroll collection",
    })
    .check()
  await page.getByRole("button", { name: "Save employee loan" }).click()
  await page.getByRole("combobox", { name: "Employee loan" }).click()
  await page.getByRole("option", { name: "Converyn · LOAN-01" }).click()
  await expect(page.getByText("Outstanding loan balance")).toBeVisible()
  await expect(
    page.getByText(/₱600.00 scheduled.*₱0.00 verified.*₱600.00 outstanding/),
  ).toBeVisible()
  for (const [kind, label] of [
    ["AMENDMENT", "Amend repayment schedule"],
    ["PRINCIPAL_ADJUSTMENT", "Adjust principal"],
    ["PAYOFF", "Schedule early payoff"],
    ["RETRY", "Authorize installment retry"],
  ]) {
    await page.getByRole("button", { name: "Change loan repayments" }).click()
    await page.getByRole("combobox", { name: "Loan change" }).click()
    await page.getByRole("option", { name: label }).click()
    const evidenceLabel =
      kind === "PAYOFF"
        ? "Contractual terms or lender payoff statement"
        : "Supporting evidence reference"
    for (const [field, value] of [
      ["Effective date", "2026-05-15"],
      [evidenceLabel, `DOC-${kind}`],
      ["Change authorization reference", "AUTH-02"],
      ["Reason for change", "Verified change"],
      ["Replacement 1 date", "2026-05-20"],
      ["Replacement 1 amount (PHP)", "550.00"],
    ])
      await page.getByLabel(field, { exact: true }).fill(value)
    if (kind === "PRINCIPAL_ADJUSTMENT")
      await page.getByLabel("Principal adjustment (PHP)").fill("50.00")
    if (kind === "RETRY") {
      await page.getByRole("combobox", { name: "Original installment" }).click()
      await page.getByRole("option", { name: /2026-05-10/ }).click()
      await page
        .getByRole("checkbox", {
          name: "I verified the original payroll will no longer withhold its uncollected reservation",
        })
        .check()
    }
    const save = page.getByRole("button", { name: "Save loan change" })
    if (kind === "AMENDMENT") {
      await save.click()
      await expect(page.getByRole("alert")).toContainText(
        "Confirm the supporting evidence",
      )
    }
    await page
      .getByRole("checkbox", {
        name: "I verified the terms and authorization for this change",
      })
      .check()
    await save.click()
    await expect(
      page.getByText(new RegExp(`DOC-${kind}.*Verified change`)),
    ).toBeVisible()
    expect(changes.at(-1)).toMatchObject({
      kind,
      confirmed: true,
      releaseApprovedRemainder: kind === "RETRY",
      authorizationReference: "AUTH-02",
      installments: [{ dueDate: "2026-05-20", amount: "550.00" }],
    })
  }
  await page
    .getByRole("button", { name: "Stop future payroll repayments" })
    .click()
  await page
    .getByLabel("Reason for stopping repayments")
    .fill("Authorization withdrawn")
  await page.getByRole("button", { name: "Confirm stop" }).click()
  await expect(
    page.getByText(/Payroll repayments stopped.*Authorization withdrawn/),
  ).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
})

test("Admin configures effective-dated recurring deduction controls on mobile", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.setViewportSize({ width: 390, height: 840 })
  await page.clock.setFixedTime(new Date("2026-04-30T16:00:00Z"))
  const writes: unknown[] = []
  await mockPayroll(page, writes, false)
  await page.goto("/module/payroll/compensation")
  await page
    .getByRole("button", { name: "Configure compensation for Ana Payroll" })
    .click()
  await page
    .getByRole("button", { name: "Configure compensation", exact: true })
    .click()
  async function choose(label: string, option: string) {
    await page.getByRole("combobox", { name: label, exact: true }).click()
    await page.getByRole("option", { name: option, exact: true }).click()
  }
  await choose("Rate basis", "Monthly")
  await page.getByLabel("Base rate (PHP per month)").fill("2000")
  await page
    .getByLabel("Reason for change")
    .fill("Synthetic deduction authorization")
  await page.getByRole("button", { name: "Add item" }).click()
  await page.getByRole("menuitem", { name: "Deduction", exact: true }).click()
  await page.getByLabel("Deduction name").fill("Authorized equipment")
  await page.getByLabel("Amount (PHP)", { exact: true }).fill("1500")
  await expect(
    page.getByRole("combobox", { name: "Deduction amount basis" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Review revision" }).click()
  await expect(page.getByRole("alert")).toContainText(
    "Complete the deduction rule",
  )
  await choose("Deduction amount basis", "Per cutoff")
  await choose("Deduction cutoff allocation", "First cutoff only")
  await choose("Deduction proration", "Non-proratable")
  await choose("Deduction authorization status", "Active")
  await choose("Partial collection", "Permitted")
  await choose("Carry-forward permission", "Prohibited")
  await page.getByLabel("Deduction recipient").fill("Synthetic recipient")
  await page.getByLabel("Deduction legal basis").fill("Synthetic legal basis")
  await page.getByLabel("Employee authorization reference").fill("AUTH-100")
  await page.getByLabel("Authorization starts").fill("2026-05-01")
  await page.getByLabel("Authorization ends").fill("2026-06-01")
  await expect(page.getByLabel("Amount (PHP per cutoff)")).toHaveValue(
    "1,500.00",
  )
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
  await page.getByRole("button", { name: "Review revision" }).click()
  await page
    .getByRole("dialog", { name: "Create this compensation revision?" })
    .getByRole("button", { name: "Create revision" })
    .click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toMatchObject({
    effectiveFrom: "2026-05-01",
    components: [
      {
        type: "RECURRING_DEDUCTION",
        amount: "1500.00",
        deductionRule: {
          basis: "PER_CUTOFF",
          allocation: "FIRST_CUTOFF_ONLY",
          proration: "NON_PRORATABLE",
          authorizationStatus: "AUTHORIZED",
          allowPartial: true,
          allowCarryForward: false,
          authorizedFrom: "2026-05-01",
          authorizedThrough: "2026-06-01",
        },
      },
    ],
  })
})

const employee = {
  id: "employee-payroll-1",
  employeeId: "EXP-1042",
  fullName: "Ana Payroll",
  employmentType: "FULL_TIME",
  status: "ACTIVE",
  startDate: "2024-04-01",
  department: { id: "department-1", name: "Engineering" },
}

test("Admin edits a recurring deduction without changing its lineage", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.clock.setFixedTime(new Date("2026-04-30T16:00:00Z"))
  const writes: unknown[] = []
  await mockPayroll(page, writes)
  const lineage = "28918fda-2468-446d-938c-58e815cb82b3"
  await page.route(
    "**/api/payroll/compensation/employee-payroll-1/history",
    (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              ...version,
              components: [
                {
                  id: "deduction-original",
                  type: "RECURRING_DEDUCTION",
                  name: "Equipment",
                  amount: "600.00",
                  deductionLineageId: lineage,
                  deductionRule: {
                    basis: "MONTHLY",
                    allocation: "BOTH_CUTOFFS",
                    proration: "PRORATABLE",
                    recipient: "Synthetic recipient",
                    legalBasis: "Synthetic basis",
                    authorizationReference: "AUTH-001",
                    authorizationStatus: "AUTHORIZED",
                    authorizedFrom: "2026-01-01",
                    authorizedThrough: null,
                    allowPartial: true,
                    allowCarryForward: false,
                  },
                },
              ],
            },
          ],
        },
      }),
  )
  await page.goto("/module/payroll/compensation")
  await page
    .getByRole("button", { name: "View compensation for Ana Payroll" })
    .click()
  await page.getByRole("tab", { name: "History" }).click()
  await expect(
    page.getByText(/Deduction: Equipment.*Monthly amount/),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Overview" }).click()
  await page
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  await page.getByLabel("Reason for change").fill("Synthetic amount update")
  await page.getByLabel("Amount (PHP per month)").fill("650")
  await page.getByRole("button", { name: "Review revision" }).click()
  await page
    .getByRole("dialog", { name: "Create this compensation revision?" })
    .getByRole("button", { name: "Create revision" })
    .click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toMatchObject({
    effectiveFrom: "2026-05-01",
    components: [
      {
        amount: "650.00",
        deductionLineageId: lineage,
        deductionRule: {
          authorizationReference: "AUTH-001",
          allowPartial: true,
        },
      },
    ],
  })
})

const version = {
  id: "compensation-1",
  payType: "MONTHLY",
  baseRate: "72500.10",
  currency: "PHP",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  changeReason: "Initial compensation setup",
  createdAt: "2026-01-01T00:00:00.000Z",
  components: [
    {
      id: "component-1",
      type: "ALLOWANCE",
      name: "Transport",
      amount: "1250.05",
      calculationType: "FIXED",
    },
  ],
}

async function mockPayroll(
  page: Page,
  writes: unknown[],
  configured = true,
  scenario?: { update: boolean; future: boolean; reads: string[] },
) {
  let saved = version
  let preferences = {
    revision: 0,
    showCompanyLogo: true,
    showEmployeeId: true,
    requirePublicationConfirmation: true,
    requireSimulationConfirmation: false,
  }
  await page.route("**/api/payroll/**", async (route) => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname
    if (method === "GET" && path.startsWith("/api/payroll/compensation"))
      scenario?.reads.push(path)
    if (method === "GET" && path === "/api/payroll/periods/current")
      return route.fulfill({
        json: {
          today: "2026-05-01",
          candidate: {
            configurationId: "configuration-1",
            frequency: "MONTHLY",
            startDate: "2026-05-01",
            endDate: "2026-05-31",
            cutoffLabel: "2026-05",
          },
          period: null,
        },
      })
    if (path.endsWith("/settings/preferences")) {
      if (method === "PUT") {
        const payload = request.postDataJSON()
        preferences = { ...payload, revision: preferences.revision + 1 }
      }
      return route.fulfill({ json: preferences })
    }
    if (
      method === "POST" &&
      path.endsWith("/compensation/employee-payroll-1/versions")
    ) {
      writes.push(request.postDataJSON())
      if (scenario?.update)
        saved = {
          ...version,
          id: "pg034-created-compensation",
          baseRate: "75500.25",
          effectiveFrom: "2026-05-01",
          changeReason: "Annual compensation adjustment",
        }
      await route.fulfill({ status: 201, json: { compensation: saved } })
      return
    }
    if (method === "POST" && path.endsWith("/settings/versions")) {
      writes.push(request.postDataJSON())
      await route.fulfill({
        status: 201,
        json: {
          configuration: {
            id: "configuration-2",
            frequency: "SEMI_MONTHLY",
            firstCutoffDay: 15,
            currency: "PHP",
            effectiveFrom: "2027-01-01",
            effectiveTo: null,
            changeReason: "Schedule update",
            createdAt: "2026-12-01T00:00:00.000Z",
            periods: [
              { startDay: 1, endDay: 15 },
              { startDay: 16, endDay: "LAST_DAY" },
            ],
          },
        },
      })
      return
    }
    if (method === "GET" && path === "/api/payroll/compensation") {
      await route.fulfill({
        json: {
          rows: [
            {
              employee: {
                ...employee,
                startDate: undefined,
              },
              compensation: configured ? saved : null,
              configurationStatus: configured ? "CONFIGURED" : "NOT_CONFIGURED",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
        },
      })
      return
    }
    if (method === "GET" && path.endsWith("/compensation/employee-payroll-1")) {
      await route.fulfill({
        json: {
          employee,
          current: configured && !scenario?.future ? saved : null,
          future: scenario?.future
            ? { ...version, effectiveFrom: "2099-12-31" }
            : null,
        },
      })
      return
    }
    if (
      method === "GET" &&
      path.endsWith("/compensation/employee-payroll-1/history")
    ) {
      await route.fulfill({
        json: {
          rows: scenario?.future
            ? [{ ...version, effectiveFrom: "2099-12-31" }]
            : configured
              ? [saved]
              : [],
        },
      })
      return
    }
    if (method === "GET" && path.endsWith("/settings/history")) {
      await route.fulfill({
        json: {
          rows: [
            {
              id: "configuration-1",
              frequency: "MONTHLY",
              firstCutoffDay: null,
              currency: "PHP",
              effectiveFrom: "2026-01-01",
              effectiveTo: null,
              changeReason: "Initial monthly schedule",
              createdAt: "2026-01-01T00:00:00.000Z",
              periods: [{ startDay: 1, endDay: "LAST_DAY" }],
            },
          ],
        },
      })
      return
    }
    if (method === "GET" && path.endsWith("/settings")) {
      await route.fulfill({
        json: {
          current: {
            id: "configuration-1",
            frequency: "MONTHLY",
            firstCutoffDay: null,
            currency: "PHP",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
            changeReason: "Initial monthly schedule",
            createdAt: "2026-01-01T00:00:00.000Z",
            periods: [{ startDay: 1, endDay: "LAST_DAY" }],
          },
          future: null,
          capabilities: {
            simulatorEnabled: true,
            liveDisbursementsEnabled: false,
            sandboxDestinationKinds: ["TEST_BANK", "TEST_EWALLET"],
          },
        },
      })
      return
    }
    await route.fulfill({
      status: 404,
      json: { error: "Unknown Payroll test endpoint" },
    })
  })
}

test("Admin creates effective-dated compensation and payroll schedule revisions", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.setViewportSize({ width: 800, height: 900 })
  const writes: unknown[] = []
  const compensationScenario = {
    update: true,
    future: false,
    reads: [] as string[],
  }
  await mockPayroll(page, writes, true, compensationScenario)
  await page.clock.setFixedTime(new Date("2026-04-30T16:00:00Z"))

  await page.goto("/module/payroll/compensation")
  await expect(
    page.getByRole("heading", { name: "Employee Compensation" }),
  ).toBeVisible()
  await expect(
    page.getByRole("cell").filter({ hasText: "₱72,500.10" }).first(),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "View compensation for Ana Payroll" })
    .click()
  await expect(page.getByRole("heading", { name: "Ana Payroll" })).toBeVisible()
  await page
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  const baseRate = page.getByLabel("Base rate (PHP per month)")
  await expect(baseRate).toHaveValue("72,500.10")
  // PG-034-F005-A002-T014 extends the original draft and confirmation assertions.
  await expect(
    page.getByRole("combobox", { name: "Rate basis" }),
  ).toContainText("Monthly")
  await expect(
    page.getByText("Current pay schedule: Monthly (once a month)"),
  ).toBeVisible()
  await expect(page.getByLabel("Effective from")).toHaveValue("2026-05-01")
  await expect(page.getByLabel("Effective from")).toHaveAttribute(
    "min",
    "2026-05-01",
  )
  await baseRate.fill("")
  await page.getByRole("button", { name: "Review revision" }).click()
  await expect(baseRate).toHaveAccessibleDescription("Base rate is required.")
  await expect(baseRate).toBeFocused()
  await baseRate.pressSequentially("25000")
  await expect(baseRate).toHaveValue("25,000")
  await baseRate.pressSequentially("e")
  await expect(baseRate).toHaveValue("25,000")
  await expect(baseRate).toHaveAccessibleDescription("Enter a valid amount.")
  await baseRate.fill("75500.25")
  await expect(baseRate).toHaveValue("75,500.25")
  await expect(page.getByLabel("Amount (PHP)", { exact: true })).toHaveValue(
    "1,250.05",
  )
  await page.getByLabel("Amount (PHP)", { exact: true }).fill("1250.5")
  await expect(page.getByLabel("Amount (PHP)", { exact: true })).toHaveValue(
    "1,250.5",
  )
  await page.getByRole("button", { name: "Add item" }).click()
  await page.getByRole("menuitem", { name: "Deduction", exact: true }).click()
  await page.getByLabel("Deduction name").fill("Equipment")
  const deduction = page.getByLabel("Amount (PHP)", { exact: true }).last()
  await deduction.fill("1500")
  await expect(deduction).toHaveValue("1,500")
  await page
    .getByLabel("Reason for change")
    .fill("Annual compensation adjustment")
  await page
    .getByLabel("Reason for change")
    .fill("  Annual compensation adjustment  ")
  await page.getByRole("button", { name: "Review revision" }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Choose an amount basis, cutoff allocation and proration for each allowance.",
  )
  expect(writes).toEqual([])
  for (const [label, option] of [
    ["Amount basis", "Monthly amount"],
    ["Cutoff allocation", "Both cutoffs"],
    ["Proration", "Proratable"],
  ]) {
    await page.getByRole("combobox", { name: label, exact: true }).click()
    await page.getByRole("option", { name: option, exact: true }).click()
  }
  await expect(page.getByLabel("Amount (PHP per month)")).toHaveValue(
    "1,250.50",
  )
  await page.getByRole("button", { name: "Review revision" }).click()
  await expect(
    page.getByRole("heading", { name: "Create this compensation revision?" }),
  ).toBeVisible()
  await expect(page.getByText("₱75,500.25", { exact: true })).toBeVisible()
  expect(writes).toEqual([])
  const earlierReads = compensationScenario.reads.length
  const send = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      new URL(request.url()).pathname ===
        "/api/payroll/compensation/employee-payroll-1/versions",
  )
  await page
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  await expect.poll(() => writes.length).toBe(1)
  expect((await send).postDataJSON()).toEqual({
    payType: "MONTHLY",
    baseRate: "75500.25",
    currency: "PHP",
    effectiveFrom: "2026-05-01",
    changeReason: "Annual compensation adjustment",
    components: [
      {
        type: "ALLOWANCE",
        name: "Transport",
        amount: "1250.50",
        allowanceBasis: "MONTHLY",
        allowanceAllocation: "BOTH_CUTOFFS",
        allowanceProration: "PRORATABLE",
      },
      { type: "RECURRING_DEDUCTION", name: "Equipment", amount: "1500.00" },
    ],
  })
  expect(writes[0]).toMatchObject({
    payType: "MONTHLY",
    baseRate: "75500.25",
    currency: "PHP",
    changeReason: "Annual compensation adjustment",
    components: expect.arrayContaining([
      expect.objectContaining({
        type: "ALLOWANCE",
        name: "Transport",
        amount: "1250.50",
        allowanceBasis: "MONTHLY",
        allowanceAllocation: "BOTH_CUTOFFS",
        allowanceProration: "PRORATABLE",
      }),
      { type: "RECURRING_DEDUCTION", name: "Equipment", amount: "1500.00" },
    ]),
  })

  await expect(
    page.getByRole("dialog").getByText("₱75,500.25", { exact: true }),
  ).toBeVisible()
  await expect
    .poll(() => compensationScenario.reads.slice(earlierReads))
    .toEqual(
      expect.arrayContaining([
        "/api/payroll/compensation",
        "/api/payroll/compensation/employee-payroll-1",
        "/api/payroll/compensation/employee-payroll-1/history",
      ]),
    )
  await page.getByRole("tab", { name: "History" }).click()
  await expect(
    page
      .getByRole("dialog")
      .getByText("Annual compensation adjustment", { exact: true }),
  ).toBeVisible()
  compensationScenario.future = true
  await page.reload()
  await page
    .getByRole("button", { name: "View compensation for Ana Payroll" })
    .click()
  await page
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  await expect(baseRate).toHaveValue("72,500.10")
  await expect(page.getByLabel("Effective from")).toHaveValue("2100-01-01")
  await expect(page.getByLabel("Effective from")).toHaveAttribute(
    "min",
    "2100-01-01",
  )
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click()
  expect(writes).toHaveLength(1)

  await page.goto("/module/payroll/settings")
  await expect(
    page.getByRole("heading", { name: "Payroll Settings" }),
  ).toBeVisible()
  await expect(
    page.getByText("1st–last day of each month", { exact: true }).first(),
  ).toBeVisible()
  const configurationHistory = page.getByRole("table", {
    name: "Payroll configuration history",
  })
  await expect(
    configurationHistory.getByText("Cutoffs", { exact: true }),
  ).toBeVisible()
  await expect(
    configurationHistory.getByText("Status", { exact: true }).nth(1),
  ).toBeVisible()
  await configurationHistory
    .getByRole("button", { name: /^View schedule effective/ })
    .click()
  const scheduleDetails = page.getByRole("dialog", { name: "Schedule details" })
  await expect(scheduleDetails.getByText("Present")).toBeVisible()
  await scheduleDetails
    .getByRole("button", { name: "Close", exact: true })
    .click()
  await expect(scheduleDetails).toBeHidden()
  await expect(page.getByRole("tab")).toHaveText([
    "Schedule",
    "Payslips",
    "Disbursements",
    "Readiness",
    "Audit History",
  ])
  for (const [tab, label] of [
    ["Payslips", "Show company logo"],
    ["Disbursements", "Confirm payout simulation"],
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click()
    await expect(
      page.getByRole("tabpanel").getByRole("switch", { name: label }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Add schedule" }),
    ).toHaveCount(0)
  }
  await page.getByRole("tab", { name: "Schedule" }).click()
  await page.getByRole("button", { name: "Add schedule" }).click()
  await page.getByRole("combobox", { name: "Payroll frequency" }).click()
  await page.getByRole("option", { name: "Semi-monthly" }).click()
  await page.getByRole("combobox", { name: "First cutoff day" }).click()
  await page.getByRole("option", { name: "15", exact: true }).click()
  await page
    .getByLabel("Reason for change")
    .fill("Align the schedule with the new pay cycle")
  await page.getByRole("button", { name: "Review schedule" }).click()
  await page
    .getByRole("button", { name: "Create schedule", exact: true })
    .click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1]).toMatchObject({
    frequency: "SEMI_MONTHLY",
    firstCutoffDay: 15,
    currency: "PHP",
    changeReason: "Align the schedule with the new pay cycle",
  })
})

test("Admin saves and discards payroll preferences", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  await mockPayroll(page, [])
  await page.setViewportSize({ width: 375, height: 812 })
  let rejectSave = true
  await page.route("**/api/payroll/settings/preferences", (route) => {
    if (route.request().method() !== "PUT" || !rejectSave)
      return route.fallback()
    rejectSave = false
    return route.fulfill({
      status: 503,
      json: { error: "Payroll preferences are temporarily unavailable." },
    })
  })
  await page.goto("/module/payroll/settings")
  await page.getByRole("tab", { name: "Payslips" }).click()
  const employeeId = page.getByRole("switch", { name: "Show employee ID" })
  await expect(employeeId).toBeChecked()
  const settings = page.getByRole("main", { name: "Payroll Settings" })
  await expect
    .poll(() =>
      settings.evaluate((element) => element.scrollWidth - element.clientWidth),
    )
    .toBeLessThanOrEqual(1)
  await employeeId.uncheck()
  await page.getByRole("button", { name: "Discard changes" }).click()
  await expect(employeeId).toBeChecked()
  await employeeId.uncheck()
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Payroll preferences are temporarily unavailable." })
      .first(),
  ).toBeVisible()
  await expect(employeeId).not.toBeChecked()
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText("Payroll preferences saved")).toBeVisible()
  await page.reload()
  await page.getByRole("tab", { name: "Payslips" }).click()
  await expect(employeeId).not.toBeChecked()
  await page.getByRole("tab", { name: "Disbursements" }).click()
  await expect(
    page.getByRole("switch", { name: "Confirm payout simulation" }),
  ).not.toBeChecked()

  // PG-040-F001-A005-T005: discarding any preference is local to the form.
  let discardedWrites = 0
  await page.route("**/api/payroll/settings/preferences", (route) => {
    if (route.request().method() === "PUT") discardedWrites++
    return route.fallback()
  })
  for (const [tab, label, checked] of [
    ["Payslips", "Show company logo", true],
    ["Payslips", "Show employee ID", false],
    ["Payslips", "Confirm payslip publication", true],
    ["Disbursements", "Confirm payout simulation", false],
  ] as const) {
    await page.getByRole("tab", { name: tab, exact: true }).click()
    const preference = page.getByRole("switch", { name: label, exact: true })
    await expect(preference).toBeChecked({ checked })
    await preference.click()
    await expect(preference).toBeChecked({ checked: !checked })
    await page.getByRole("button", { name: "Discard changes" }).click()
    await expect(preference).toBeChecked({ checked })
    await expect(
      page.getByRole("button", { name: "Save changes" }),
    ).toBeDisabled()
    expect(discardedWrites).toBe(0)
  }
})

test("Admin can open unconfigured compensation with the keyboard", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const writes: unknown[] = []
  await mockPayroll(page, writes, false)
  await page.goto("/module/payroll/compensation")

  const action = page.getByRole("button", {
    name: "Configure compensation for Ana Payroll",
  })
  await expect(action.locator("svg")).toHaveCount(1)
  await expect(action.getByText("Configure compensation")).toBeHidden()
  await action.focus()
  await action.press("Enter")

  await expect(page.getByRole("heading", { name: "Ana Payroll" })).toBeVisible()
  await page
    .getByRole("button", { name: "Configure compensation", exact: true })
    .click()
  await expect(page.getByLabel("Base rate (PHP)")).toBeVisible()

  // PG-034-F005-A001-T013 separately follows actual keyboard traversal.
  await page.reload()
  for (let step = 0; step < 50; step++) {
    if (await action.evaluate((node) => node === document.activeElement)) break
    await page.keyboard.press("Tab")
  }
  await expect(action).toBeFocused()
  await page.keyboard.press("Enter")
  const drawer = page.getByRole("dialog")
  await expect(
    drawer.getByRole("heading", { name: "Ana Payroll" }),
  ).toBeVisible()
  const overview = drawer.getByRole("tab", { name: "Overview" })
  for (let step = 0; step < 24; step++) {
    if (await overview.evaluate((node) => node === document.activeElement))
      break
    await page.keyboard.press("Tab")
  }
  await expect(overview).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(drawer.getByRole("tab", { name: "History" })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(drawer.getByText("No compensation versions yet.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(action).toBeFocused()
  await page.keyboard.press("Enter")
  const configure = drawer.getByRole("button", {
    name: "Configure compensation",
    exact: true,
  })
  for (let step = 0; step < 24; step++) {
    if (await configure.evaluate((node) => node === document.activeElement))
      break
    await page.keyboard.press("Tab")
  }
  await expect(configure).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(drawer.getByLabel("Base rate (PHP)")).toBeVisible()
  const cancel = drawer.getByRole("button", { name: "Cancel", exact: true })
  for (let step = 0; step < 30; step++) {
    if (await cancel.evaluate((node) => node === document.activeElement)) break
    await page.keyboard.press("Tab")
  }
  await expect(cancel).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(
    drawer.getByRole("heading", { name: "Ana Payroll", exact: true }),
  ).toBeVisible()
  expect(writes).toEqual([])
})

test("Superadmin can read compensation and settings without write controls", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await mockPayroll(page, [])

  await page.goto("/module/payroll/compensation")
  await expect(
    page.getByRole("heading", { name: "Employee Compensation" }),
  ).toBeVisible()
  await expect(page.getByText("Read only", { exact: true })).toBeVisible()
  await page
    .getByRole("button", { name: "View compensation for Ana Payroll" })
    .click()
  await expect(
    page.getByRole("definition").filter({ hasText: "₱72,500.10" }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Create revision", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Configure compensation" }),
  ).toHaveCount(0)

  await page.goto("/module/payroll/settings")
  await expect(
    page.getByRole("heading", { name: "Payroll Settings" }),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Add schedule" })).toHaveCount(
    0,
  )
  await expect(
    page
      .getByRole("definition")
      .filter({ hasText: "Initial monthly schedule" }),
  ).toBeVisible()
})

for (const role of ["STAFF", "USER"] as const)
  test(`${role} cannot access Payroll compensation routes`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    const payrollReads: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/payroll"))
        payrollReads.push(request.url())
    })
    await page.goto("/module/payroll/compensation")
    await expect(page).toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
    await expect(
      page.getByRole("heading", { name: "Employee Compensation" }),
    ).toHaveCount(0)
    expect(payrollReads).toEqual([])
  })

test("Compensation paginates all employees and resets to page one on search", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const employees = Array.from({ length: 22 }, (_, index) => ({
    employee: {
      ...employee,
      id: "employee-" + index,
      fullName: "Employee " + String(index + 1).padStart(2, "0"),
    },
    compensation: null,
    configurationStatus: "NOT_CONFIGURED",
  }))
  let releasePageTwo = () => {}
  const pageTwo = new Promise<void>((resolve) => {
    releasePageTwo = resolve
  })
  await page.route("**/api/payroll/compensation?**", async (route) => {
    const params = new URL(route.request().url()).searchParams
    const current = Number(params.get("page") ?? 1)
    const search = params.get("search") ?? ""
    const matches = employees.filter((entry) =>
      entry.employee.fullName.includes(search),
    )
    if (current === 2) await pageTwo
    await route.fulfill({
      json: {
        rows: matches.slice((current - 1) * 10, current * 10),
        page: current,
        pageSize: 10,
        total: matches.length,
      },
    })
  })

  await page.goto("/module/payroll/compensation")
  await expect(page.getByText("Showing 1–10 of 22 employees")).toBeVisible()
  const pagination = page.getByRole("navigation", {
    name: "Compensation pages",
  })
  await expect(
    pagination.getByRole("button", { name: "Previous page" }),
  ).toBeDisabled()
  await pagination.getByRole("button", { name: "Next page" }).click()
  await expect(
    page.getByRole("table", { name: "Employee compensation" }),
  ).toHaveAttribute("aria-busy", "true")
  releasePageTwo()
  await expect(page.getByText("Showing 11–20 of 22 employees")).toBeVisible()
  await pagination.getByRole("button", { name: "Next page" }).click()
  await expect(page.getByText("Showing 21–22 of 22 employees")).toBeVisible()
  await expect(
    pagination.getByRole("button", { name: "Next page" }),
  ).toBeDisabled()
  const search = page.getByRole("searchbox", { name: "Search employees" })
  await search.fill("Employee 22")
  await expect(page.getByText("Showing 1–1 of 1 employees")).toBeVisible()
  await expect(
    page.getByRole("button", {
      name: "Configure compensation for Employee 22",
    }),
  ).toBeVisible()
})
