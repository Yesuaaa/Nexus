import assert from "node:assert/strict"
import { test } from "node:test"
import { actor, startDisbursements } from "../../support/pg035-disbursements.js"

test(
  "premium policies preserve revisions, authorization and activation rollback",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "premium-admin")
    const independent = await actor(prisma, "premium-independent")
    const reader = await actor(prisma, "premium-reader", "SUPERADMIN")
    const staff = await actor(prisma, "premium-staff", "STAFF")
    const client = await actor(prisma, "premium-client", "USER")
    const path = `${base}/payroll/settings/premium-policies`
    const call = (who: typeof admin, suffix = "", body?: unknown) =>
      fetch(path + suffix, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...who.headers,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    const rules = [
      ["ORDINARY", "1.00", "1.25"],
      ["REST_DAY", "1.30", "1.69"],
      ["SPECIAL_DAY", "1.30", "1.69"],
      ["SPECIAL_DAY_REST", "1.50", "1.95"],
      ["REGULAR_HOLIDAY", "2.00", "2.60"],
      ["REGULAR_HOLIDAY_REST", "2.60", "3.38"],
      ["DOUBLE_REGULAR", "3.00", "3.90"],
      ["DOUBLE_REGULAR_REST", "3.90", "5.07"],
      ["DOUBLE_SPECIAL", "1.50", "1.95"],
      ["DOUBLE_SPECIAL_REST", "1.95", "2.535"],
    ].map(([classification, firstHours, overtime]) => ({
      classification,
      firstHours,
      overtime,
    }))
    const policy = {
      name: "Synthetic policy",
      effectiveFrom: "2099-01-01",
      reason: "Synthetic test revision",
      enabled: true,
      eligibilityGroups: ["MONTHLY", "DAILY", "HOURLY"],
      eligibilityNotes: "Synthetic covered employee criteria",
      coverageConfirmed: true,
      policyReference: "Synthetic reviewed source",
      monthlyAnnualDays: "365",
      monthlyNormalHours: "8",
      dailyNormalHours: "8",
      monthlyOvertimeThresholdMinutes: 480,
      dailyOvertimeThresholdMinutes: 480,
      hourlyOvertimeThresholdMinutes: 480,
      nightEnabled: true,
      nightPercent: "10",
      nightStart: "22:00",
      nightEnd: "06:00",
      rules,
    }
    const treatments = {
      gross: "INCLUDED",
      sss: "INCLUDED",
      philhealth: "EXCLUDED",
      pagibig: "UNRESOLVED",
      withholding: "INCLUDED",
      regularOrSupplementary: "SUPPLEMENTARY",
      minimumWageEarner: "UNRESOLVED",
      thirteenthMonth: "EXCLUDED",
    }
    const references = Object.fromEntries(
      Object.keys(treatments).map((key) => [key, `Synthetic reference ${key}`]),
    )
    const financialTreatmentRules = [
      {
        identity: "OVERTIME",
        workClassification: "ORDINARY",
        payBasis: "HOURLY",
        treatments,
        references,
      },
    ]
    assert.equal(
      (
        await call(admin, "", {
          ...policy,
          financialTreatmentRules: [
            ...financialTreatmentRules,
            ...financialTreatmentRules,
          ],
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await call(admin, "", {
          ...policy,
          financialTreatmentRules: [
            { ...financialTreatmentRules[0], references: {} },
          ],
        })
      ).status,
      400,
    )
    const treatmentDraft = await call(admin, "", {
      ...policy,
      financialTreatmentRules,
    })
    assert.equal(treatmentDraft.status, 201)
    const treatmentPolicy = (await treatmentDraft.json()) as { id: string }
    assert.equal(
      (await call(admin, `/${treatmentPolicy.id}/review`, {})).status,
      403,
    )
    assert.equal(
      (await call(staff, `/${treatmentPolicy.id}/review`, {})).status,
      403,
    )
    assert.equal(
      (await call(independent, `/${treatmentPolicy.id}/review`, {})).status,
      200,
    )
    const stored = await prisma.payrollPremiumPolicy.findUniqueOrThrow({
      where: { id: treatmentPolicy.id },
    })
    assert.equal(stored.reviewedBy, independent.user.id)
    assert.deepEqual(stored.financialTreatmentRules, financialTreatmentRules)
    await assert.rejects(
      prisma.payrollPremiumPolicy.update({
        where: { id: treatmentPolicy.id },
        data: { financialTreatmentRules: [] },
      }),
    )
    assert.equal((await call(reader)).status, 200)
    assert.equal(
      (await call(admin, "", { ...policy, hourlyOvertimeThresholdMinutes: 0 }))
        .status,
      400,
    )
    assert.equal(
      (
        await call(admin, "", {
          ...policy,
          hourlyOvertimeThresholdMinutes: 1.5,
        })
      ).status,
      400,
    )
    for (const denied of [reader, staff, client])
      assert.equal((await call(denied, "", policy)).status, 403)
    for (const denied of [staff, client])
      assert.equal((await call(denied)).status, 403)
    assert.equal(
      (
        await call(admin, "", {
          ...policy,
          rules: [{ ...rules[0], overtime: "-1" }],
        })
      ).status,
      400,
    )
    assert.equal(
      (await call(admin, "", { ...policy, nightStart: "25:00" })).status,
      400,
    )
    assert.equal(
      (await call(admin, "", { ...policy, effectiveFrom: "2099-02-30" }))
        .status,
      400,
    )
    assert.equal(
      (await call(admin, "", { ...policy, nightPercent: "-1" })).status,
      400,
    )
    assert.equal(
      (
        await call(admin, "", {
          ...policy,
          nightStart: "22:00",
          nightEnd: "22:00",
        })
      ).status,
      400,
    )
    for (const invalid of [
      {
        ...policy,
        rules: rules.map((rule, index) =>
          index === 0 ? { ...rule, overtime: "1.24" } : rule,
        ),
      },
      { ...policy, nightPercent: "9.99" },
      { ...policy, nightPercent: "0" },
      { ...policy, nightStart: "23:00" },
      { ...policy, monthlyAnnualDays: null },
      { ...policy, eligibilityNotes: "" },
    ]) {
      const response = await call(admin, "", invalid)
      assert.equal(response.status, 201)
      const draft = (await response.json()) as { id: string }
      assert.equal((await call(admin, `/${draft.id}/review`, {})).status, 409)
    }
    const incomplete = await call(admin, "", {
      ...policy,
      coverageConfirmed: false,
      rules: [],
    })
    assert.equal(incomplete.status, 201)
    const incompleteBody = (await incomplete.json()) as {
      id: string
      status: string
    }
    assert.equal(incompleteBody.status, "DRAFT")
    assert.equal(
      (await call(admin, `/${incompleteBody.id}/review`, {})).status,
      409,
    )
    const pastResponse = await call(admin, "", {
      ...policy,
      effectiveFrom: "2020-01-01",
    })
    const past = (await pastResponse.json()) as { id: string }
    assert.equal((await call(admin, `/${past.id}/review`, {})).status, 200)
    assert.equal((await call(admin, `/${past.id}/activate`, {})).status, 409)
    const created = await call(admin, "", policy)
    assert.equal(created.status, 201)
    const first = (await created.json()) as {
      id: string
      status: string
      rules: { classification: string; firstHours: string; overtime: string }[]
    }
    assert.equal(first.status, "DRAFT")
    const ordinary = first.rules.find(
      (rule) => rule.classification === "ORDINARY",
    )!
    assert.equal(ordinary.firstHours, "1")
    assert.equal(ordinary.overtime, "1.25")
    assert.equal((await call(reader, `/${first.id}/review`, {})).status, 403)
    assert.equal((await call(admin, `/${first.id}/activate`, {})).status, 409)
    assert.equal((await call(admin, `/${first.id}/review`, {})).status, 200)
    assert.equal((await call(admin, `/${first.id}/activate`, {})).status, 200)
    await assert.rejects(
      prisma.payrollPremiumPolicy.update({
        where: { id: first.id },
        data: { name: "Overwrite" },
      }),
    )
    await assert.rejects(
      prisma.payrollPremiumRate.update({
        where: {
          policyId_classification: {
            policyId: first.id,
            classification: "ORDINARY",
          },
        },
        data: { overtime: "9" },
      }),
    )
    const secondResponse = await call(admin, "", {
      ...policy,
      previousId: first.id,
      name: "Second revision",
      effectiveFrom: "2099-02-01",
    })
    assert.equal(secondResponse.status, 201)
    const second = (await secondResponse.json()) as { id: string }
    assert.equal((await call(admin, `/${second.id}/review`, {})).status, 200)
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION premium_audit_failure() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'synthetic audit failure'; END; $$ LANGUAGE plpgsql`,
    )
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER premium_audit_failure BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION premium_audit_failure()`,
    )
    assert.equal((await call(admin, `/${second.id}/activate`, {})).status, 500)
    assert.equal(
      (
        await prisma.payrollPremiumPolicy.findUniqueOrThrow({
          where: { id: second.id },
        })
      ).status,
      "REVIEWED",
    )
    assert.equal(
      (
        await prisma.payrollPremiumPolicy.findUniqueOrThrow({
          where: { id: first.id },
        })
      ).status,
      "ACTIVE",
    )
    await prisma.$executeRawUnsafe(
      `DROP TRIGGER premium_audit_failure ON "WorkforceManagementChange"`,
    )
    assert.equal((await call(admin, `/${second.id}/activate`, {})).status, 200)
    const staleResponse = await call(admin, "", {
      ...policy,
      previousId: first.id,
      effectiveFrom: "2099-03-01",
    })
    const stale = (await staleResponse.json()) as { id: string }
    assert.equal((await call(admin, `/${stale.id}/review`, {})).status, 200)
    assert.equal((await call(admin, `/${stale.id}/activate`, {})).status, 409)
    const conflictResponse = await call(admin, "", {
      ...policy,
      previousId: second.id,
      effectiveFrom: "2099-02-01",
    })
    const conflict = (await conflictResponse.json()) as { id: string }
    assert.equal(conflictResponse.status, 201)
    assert.equal((await call(admin, `/${conflict.id}/review`, {})).status, 200)
    assert.equal(
      (await call(admin, `/${conflict.id}/activate`, {})).status,
      409,
    )
    assert.equal(
      (
        await prisma.payrollPremiumPolicy.findUniqueOrThrow({
          where: { id: first.id },
          include: { rules: true },
        })
      ).rules.length,
      10,
    )
    assert.ok(
      (await prisma.workforceManagementChange.count({
        where: { subjectId: first.id, action: "VERSION_CREATED" },
      })) >= 3,
    )
  },
)
