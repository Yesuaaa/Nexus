import { quoteCsvField } from "../../shared/report-csv.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject } from "../../shared/validation.js"

const fields = [
  "accountNumber",
  "accountHolder",
  "amount",
  "currency",
  "instructionReference",
  "batchReference",
  "preparedDate",
  "employeeReference",
  "static",
] as const
type Field = (typeof fields)[number]
export type BankColumn = {
  field: Field
  header: string
  required: boolean
  maxLength?: number
  value?: string
}
export type BankCsvConfig = {
  delimiter: "," | ";" | "|" | "\t"
  header: boolean
  bom: boolean
  lineEnding: "LF" | "CRLF"
  dateFormat: "YYYY-MM-DD" | "YYYYMMDD" | "DD/MM/YYYY"
  amountFormat: "DECIMAL_2" | "MINOR_UNITS"
  columns: BankColumn[]
}

// Reject formula-like values instead of changing the exact value sent to a bank.
export function isBankCsvValue(value: string) {
  return (
    !value.includes("\0") &&
    !/^[\s\uFEFF]*[=+@-]|^[\t\r\n]|\uFFFD|[\uD800-\uDFFF]/u.test(value)
  )
}

export function parseBankCsv(value: unknown): BankCsvConfig {
  if (
    !isPlainObject(value) ||
    (value.delimiter !== "," &&
      value.delimiter !== ";" &&
      value.delimiter !== "|" &&
      value.delimiter !== "\t") ||
    typeof value.header !== "boolean" ||
    typeof value.bom !== "boolean" ||
    (value.lineEnding !== "LF" && value.lineEnding !== "CRLF") ||
    (value.dateFormat !== "YYYY-MM-DD" &&
      value.dateFormat !== "YYYYMMDD" &&
      value.dateFormat !== "DD/MM/YYYY") ||
    (value.amountFormat !== "DECIMAL_2" &&
      value.amountFormat !== "MINOR_UNITS") ||
    !Array.isArray(value.columns) ||
    value.columns.length < 3 ||
    value.columns.length > 30
  )
    fail(400, "Enter a supported UTF-8 CSV configuration")

  const columns = (value.columns as unknown[]).map(
    (column, index): BankColumn => {
      if (
        !isPlainObject(column) ||
        !fields.includes(column.field as Field) ||
        typeof column.header !== "string" ||
        column.header.length > 80 ||
        (value.header && !column.header.trim()) ||
        !isBankCsvValue(column.header) ||
        typeof column.required !== "boolean" ||
        (column.maxLength !== undefined &&
          (typeof column.maxLength !== "number" ||
            !Number.isInteger(column.maxLength) ||
            column.maxLength < 1 ||
            column.maxLength > 240)) ||
        (column.field === "static" &&
          (typeof column.value !== "string" ||
            column.value.length >
              Math.min(
                typeof column.maxLength === "number" ? column.maxLength : 240,
                240,
              ) ||
            (column.required && !column.value.trim()) ||
            !isBankCsvValue(column.value)))
      )
        fail(400, `Invalid configuration for column ${index + 1}`)
      return {
        field: column.field as Field,
        header: column.header,
        required: column.required,
        ...(typeof column.maxLength === "number" && {
          maxLength: column.maxLength,
        }),
        ...(column.field === "static" &&
          typeof column.value === "string" && { value: column.value }),
      }
    },
  )
  for (const required of ["accountNumber", "accountHolder", "amount"] as const)
    if (!columns.some((column) => column.field === required && column.required))
      fail(400, `Map ${required} as a required column`)
  return {
    delimiter: value.delimiter,
    header: value.header,
    bom: value.bom,
    lineEnding: value.lineEnding,
    dateFormat: value.dateFormat,
    amountFormat: value.amountFormat,
    columns,
  }
}

export function renderBankCsv(
  config: BankCsvConfig,
  rows: readonly string[][],
) {
  const lines = config.header
    ? [config.columns.map(({ header }) => header), ...rows]
    : rows
  const ending = config.lineEnding === "LF" ? "\n" : "\r\n"
  return Buffer.from(
    (config.bom ? "\uFEFF" : "") +
      lines
        .map((row) => row.map(quoteCsvField).join(config.delimiter))
        .join(ending) +
      ending,
    "utf8",
  )
}
