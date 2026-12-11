import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { $Enums, Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { projectConsultationMigration } from "../project-conversations/project-consultation-schema.js"
import {
  invoiceCreditConstraint,
  invoiceCurrencyConstraint,
  invoiceSettlementMigration,
} from "../billing/invoice-settlement-schema.js"
import {
  newPayrollColumns,
  newPayrollEnumLabels,
  newPayrollEnums,
  newPayrollModels,
  payrollReleaseMigrations,
} from "./payroll-schema-release.js"

export const databaseProbeOptions = { maxWait: 2_500, timeout: 3_500 }
export const workforceLogWindowMigration =
  "20261209110000_workforce_log_windows"

const migrationsDirectory = new URL(
  "../../../prisma/migrations/",
  import.meta.url,
)
const columns = JSON.stringify(
  Object.values(Prisma.ModelName).map((name) => ({
    name,
    columns: Object.values(Prisma[`${name}ScalarFieldEnum`]),
    payroll_columns: newPayrollColumns[name] ?? [],
    payroll_model: newPayrollModels.has(name),
  })),
)
const enums = JSON.stringify(
  Object.entries($Enums).map(([name, labels]) => ({
    name,
    labels: Object.values(labels).sort(),
    payroll_labels: newPayrollEnumLabels[name] ?? [],
    payroll_enum: newPayrollEnums.has(name),
  })),
)

type Fingerprint = { count: number; digest: string }
type Readiness = {
  compatible: boolean
  full: boolean
  payroll: boolean
  workforceLogWindows: boolean
}
const stagedMigrations = new Set([
  projectConsultationMigration,
  invoiceSettlementMigration,
  workforceLogWindowMigration,
  ...payrollReleaseMigrations,
])
let expectedMigrations:
  | {
      full: Fingerprint
      base: Fingerprint
      staged: string
      payrollCount: number
    }
  | undefined
let inFlight: Promise<Readiness> | undefined

function releaseMigrations() {
  if (expectedMigrations) return expectedMigrations
  const names = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
  const entries = names.map((name) => {
    const sql = readFileSync(
      new URL(`${name}/migration.sql`, migrationsDirectory),
    )
    return { name, checksum: createHash("sha256").update(sql).digest("hex") }
  })
  function fingerprint(list: typeof entries): Fingerprint {
    return {
      count: list.length,
      digest: createHash("sha256")
        .update(
          list.map(({ name, checksum }) => `${name}:${checksum}`).join(","),
        )
        .digest("hex"),
    }
  }
  const staged = entries.filter(({ name }) => stagedMigrations.has(name))
  if (staged.length !== stagedMigrations.size)
    throw new Error("A staged migration is missing from the release")
  expectedMigrations = {
    full: fingerprint(entries),
    base: fingerprint(
      entries.filter(({ name }) => !stagedMigrations.has(name)),
    ),
    staged: JSON.stringify(
      staged.map(({ name, checksum }) => ({
        name,
        expected_checksum: checksum,
        payroll: payrollReleaseMigrations.has(name),
      })),
    ),
    payrollCount: payrollReleaseMigrations.size,
  }
  return expectedMigrations
}

async function verifySchema(): Promise<Readiness> {
  const unavailable = {
    compatible: false,
    full: false,
    payroll: false,
    workforceLogWindows: false,
  }
  try {
    const prisma = getPrisma()
    if (!prisma) return unavailable
    const expected = releaseMigrations()
    if (expected.full.count === 0) return unavailable

    return await prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`SET LOCAL statement_timeout = '2500ms'`
      const [result] = await transaction.$queryRaw<Readiness[]>`
        WITH staged AS (
          SELECT * FROM jsonb_to_recordset(${expected.staged}::jsonb) AS entry(name text, expected_checksum text, payroll boolean)
        ), ledger AS (
          SELECT count(*) AS count, bool_and(finished_at IS NOT NULL) AS finished,
                 encode(sha256(convert_to(string_agg(migration_name || ':' || checksum, ','
                   ORDER BY migration_name COLLATE "C"), 'UTF8')), 'hex') AS digest,
                 count(*) FILTER (WHERE staged.name IS NULL) AS base_count,
                 bool_and(finished_at IS NOT NULL)
                   FILTER (WHERE staged.name IS NULL) AS base_finished,
                 encode(sha256(convert_to(string_agg(migration_name || ':' || checksum, ','
                   ORDER BY migration_name COLLATE "C")
                   FILTER (WHERE staged.name IS NULL), 'UTF8')), 'hex') AS base_digest,
                 count(DISTINCT migration_name) FILTER (WHERE checksum = staged.expected_checksum) AS staged_count,
                 count(DISTINCT migration_name) FILTER (WHERE staged.payroll AND finished_at IS NOT NULL) AS payroll_count,
                 count(*) FILTER (WHERE migration_name = ${projectConsultationMigration} AND finished_at IS NOT NULL) > 0 AS consultations_applied,
                 count(*) FILTER (WHERE migration_name = ${invoiceSettlementMigration} AND finished_at IS NOT NULL) > 0 AS invoice_settlement_applied,
                 count(*) FILTER (WHERE migration_name = ${workforceLogWindowMigration} AND finished_at IS NOT NULL) > 0 AS log_windows_applied
          FROM (
            SELECT migration_name, checksum, finished_at
            FROM public._prisma_migrations
            WHERE rolled_back_at IS NULL
            LIMIT ${expected.full.count + 1}
          ) AS active LEFT JOIN staged ON staged.name = active.migration_name
        ), release AS (
          SELECT finished AND count = ${expected.full.count} AND digest = ${expected.full.digest} AS full,
                 base_finished AND base_count = ${expected.base.count}
                   AND base_digest = ${expected.base.digest}
                   AND count = base_count + staged_count AS base,
                 payroll_count = ${expected.payrollCount} AS payroll,
                 consultations_applied, invoice_settlement_applied, log_windows_applied
          FROM ledger
        )
        SELECT (
          (release.full OR release.base)
          AND current_schema() = 'public'
          AND current_setting('transaction_read_only') = 'off'
          AND NOT EXISTS (
              SELECT 1
              FROM jsonb_to_recordset(${columns}::jsonb)
                AS model(name text, columns jsonb, payroll_columns jsonb, payroll_model boolean)
              CROSS JOIN LATERAL jsonb_array_elements_text(model.columns) AS expected_column(name)
              LEFT JOIN pg_catalog.pg_class AS relation
                ON relation.oid = to_regclass(format('%I', model.name))
                AND relation.relnamespace = 'public'::regnamespace
                AND relation.relkind IN ('r', 'p')
              LEFT JOIN pg_catalog.pg_attribute AS attribute
                ON attribute.attrelid = relation.oid
                AND attribute.attname = expected_column.name
                AND attribute.attnum > 0 AND NOT attribute.attisdropped
              WHERE attribute.attnum IS NULL
                AND (model.name <> 'ProjectConsultation' OR release.consultations_applied)
                AND (model.name <> 'WorkforceLogWindow' OR release.log_windows_applied)
                AND (release.payroll OR (NOT model.payroll_model AND NOT (model.payroll_columns ? expected_column.name)))
          )
          AND (NOT release.invoice_settlement_applied OR (
            EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid = to_regclass('public."Invoice"') AND conname = ${invoiceCurrencyConstraint})
            AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid = to_regclass('public."InvoicePayment"') AND conname = ${invoiceCreditConstraint})
          ))
          AND NOT EXISTS (
              SELECT 1 FROM jsonb_to_recordset(${enums}::jsonb)
                AS expected_enum(name text, labels jsonb, payroll_labels text[], payroll_enum boolean)
              LEFT JOIN pg_catalog.pg_type AS enum_type
                ON enum_type.typnamespace = 'public'::regnamespace
                AND enum_type.typname = expected_enum.name
                AND enum_type.typtype = 'e'
              CROSS JOIN LATERAL (
                SELECT jsonb_agg(enumlabel ORDER BY enumlabel COLLATE "C")
                    AS labels FROM pg_catalog.pg_enum WHERE enumtypid = enum_type.oid
              ) AS actual
              WHERE (release.payroll OR NOT expected_enum.payroll_enum)
                AND CASE WHEN release.payroll THEN expected_enum.labels IS DISTINCT FROM actual.labels
                  ELSE expected_enum.labels - expected_enum.payroll_labels IS DISTINCT FROM actual.labels - expected_enum.payroll_labels
                END
          )
        ) IS TRUE AS compatible,
        release.full IS TRUE AS full,
        release.payroll AS payroll,
        release.log_windows_applied AS "workforceLogWindows"
        FROM release
      `
      return result
    }, databaseProbeOptions)
  } catch {
    return unavailable
  }
}

export function readSchemaReadiness() {
  // Share concurrent probes, while checking fresh state for the next request.
  inFlight ??= verifySchema().finally(() => {
    inFlight = undefined
  })
  return inFlight
}

export function checkSchemaReadiness(requireFullRelease = false) {
  return readSchemaReadiness().then(
    ({ compatible, full }) => compatible && (!requireFullRelease || full),
  )
}
