import assert from "node:assert/strict"
import { test } from "node:test"
import {
  changedServiceFields,
  newPackage,
  rebaseServiceForm,
  serviceFields,
  serviceFormValues,
} from "../src/features/services/model/service-form.ts"

const servicePackage = (id, overrides = {}) => ({
  id,
  name: id,
  description: `${id} package`,
  includedFeatures: ["Support"],
  pricingModel: "FIXED",
  currency: "PHP",
  amount: "1000.00",
  billingInterval: null,
  isPricingPublic: true,
  isActive: true,
  displayOrder: 0,
  isRecommended: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
})

const service = (overrides = {}) => ({
  id: "service-1",
  name: "Website",
  description: "A website",
  iconKey: "code",
  imageUrl: null,
  imageAltText: null,
  clientRequirements: ["Brand guide"],
  requiresConsultation: false,
  requiresAgreement: true,
  requiresPayment: true,
  requiresQuotationApproval: false,
  consultationNotes: null,
  keyBenefits: [],
  isActive: true,
  pricingTemplateId: null,
  pricingTemplate: null,
  packages: [
    servicePackage("Basic"),
    servicePackage("Premium", { displayOrder: 1 }),
  ],
  departments: [
    { id: "dept-1", name: "Design", code: null, color: "teal" },
    { id: "dept-2", name: "Web", code: null, color: "teal" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
})

const changes = (saved, values) =>
  changedServiceFields(saved, serviceFields(values, Boolean(saved?.imageUrl)))
const editPackage = (values, id, update) => ({
  ...values,
  packages: values.packages.map((item) =>
    item.id === id ? { ...item, ...update } : item,
  ),
})

test("an untouched form has nothing to send, also for older services", () => {
  for (const saved of [
    null,
    service(),
    service({ packages: [] }),
    service({
      packages: ["A", "B", "C", "D"].map((id, displayOrder) =>
        servicePackage(id, { displayOrder, includedFeatures: [] }),
      ),
    }),
  ])
    assert.deepEqual(changes(saved, serviceFormValues(saved)), {})
})

test("only the edited fields are sent", () => {
  const saved = service()
  const values = serviceFormValues(saved)
  assert.deepEqual(
    changes(saved, {
      ...values,
      description: " New text ",
      departmentIds: ["dept-2", "dept-1"],
    }),
    { description: "New text" },
  )
  assert.deepEqual(
    Object.keys(
      changes(saved, editPackage(values, "Basic", { amount: "1200" })),
    ),
    ["packages"],
  )
})

test("a new package is sent without an identifier", () => {
  const saved = service()
  const values = serviceFormValues(saved)
  const { packages } = changes(saved, {
    ...values,
    packages: [
      ...values.packages,
      { ...newPackage(2), name: "Gold", features: ["Everything"] },
    ],
  })
  assert.deepEqual(
    packages.map((item) => item.id),
    ["Basic", "Premium", undefined],
  )
})

test("another admin's changes survive an edit made on an older version", () => {
  const saved = service()
  const latest = service({
    name: "Website design",
    isActive: false,
    packages: [
      servicePackage("Basic", { amount: "1500.00" }),
      servicePackage("Premium", { displayOrder: 1 }),
      servicePackage("Gold", { displayOrder: 2 }),
    ],
  })
  const typed = editPackage(
    { ...serviceFormValues(saved), description: "Typed" },
    "Premium",
    { description: "Typed premium" },
  )
  const { values, conflicts } = rebaseServiceForm(typed, saved, latest)
  assert.equal(values.name, "Website design")
  assert.equal(values.description, "Typed")
  assert.deepEqual(
    values.packages.map(({ name, amount, description }) => [
      name,
      amount,
      description,
    ]),
    [
      ["Basic", "1500.00", "Basic package"],
      ["Premium", "1000.00", "Typed premium"],
      ["Gold", "1000.00", "Gold package"],
    ],
  )
  assert.deepEqual(conflicts, ["packages"])
  assert.deepEqual(Object.keys(changes(latest, values)), [
    "description",
    "packages",
  ])
})

test("removals on either side are respected", () => {
  const saved = service()
  const base = serviceFormValues(saved)
  const removedHere = {
    ...base,
    packages: base.packages.filter(({ id }) => id !== "Premium"),
  }
  const changedThere = service({
    packages: [
      servicePackage("Basic", { amount: "1500.00" }),
      servicePackage("Premium", { displayOrder: 1 }),
    ],
  })
  assert.deepEqual(
    rebaseServiceForm(removedHere, saved, changedThere).values.packages.map(
      ({ id, amount }) => [id, amount],
    ),
    [["Basic", "1500.00"]],
  )

  const removedThere = service({ packages: [servicePackage("Basic")] })
  const editedBasic = editPackage(base, "Basic", { amount: "900" })
  assert.deepEqual(
    rebaseServiceForm(editedBasic, saved, removedThere).values.packages.map(
      ({ id }) => id,
    ),
    ["Basic"],
  )
  // An edited package that was removed meanwhile comes back as a new one.
  const editedPremium = editPackage(base, "Premium", { amount: "900" })
  assert.deepEqual(
    rebaseServiceForm(editedPremium, saved, removedThere).values.packages.map(
      ({ id, isNew }) => [id, Boolean(isNew)],
    ),
    [
      ["Basic", false],
      ["Premium", true],
    ],
  )
})

test("only one package stays recommended after both sides chose one", () => {
  const saved = service()
  const typed = editPackage(serviceFormValues(saved), "Basic", {
    isRecommended: true,
  })
  const latest = service({
    packages: [
      servicePackage("Basic"),
      servicePackage("Premium", { displayOrder: 1, isRecommended: true }),
    ],
  })
  assert.deepEqual(
    rebaseServiceForm(typed, saved, latest).values.packages.map(
      ({ isRecommended }) => isRecommended,
    ),
    [true, false],
  )
})

test("a retry after a lost response finds nothing left to save", () => {
  const saved = service()
  const base = serviceFormValues(saved)
  const typed = {
    ...base,
    name: "Renamed",
    packages: [
      ...base.packages,
      { ...newPackage(2), name: "Gold", description: "All", features: ["All"] },
    ],
  }
  const latest = service({
    name: "Renamed",
    packages: [
      ...saved.packages,
      servicePackage("gold-id", {
        name: "Gold",
        description: "All",
        includedFeatures: ["All"],
        pricingModel: "CUSTOM_QUOTE",
        amount: null,
        displayOrder: 2,
      }),
    ],
  })
  const { values, conflicts } = rebaseServiceForm(typed, saved, latest)
  assert.deepEqual(changes(latest, values), {})
  assert.deepEqual(conflicts, ["packages"])
})
