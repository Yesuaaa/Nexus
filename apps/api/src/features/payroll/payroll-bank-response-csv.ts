import { fail } from "../../shared/http-error.js"
import { isPlainObject } from "../../shared/validation.js"
import { hasValidCalendarDay } from "../../shared/calendar-date.js"

export const bankResponseFields = [
  "bankReference",
  "instructionReference",
  "batchReference",
  "account",
  "amount",
  "currency",
  "transactionDate",
  "processingDate",
  "resultCode",
  "description",
  "status",
  "reason",
  "originalPaymentReference",
] as const
type Field = (typeof bankResponseFields)[number]
const statuses = [
  "SUCCESS",
  "FAILED",
  "PENDING",
  "REJECTED",
  "RETURNED",
  "UNKNOWN",
] as const
type Status = (typeof statuses)[number]
export const bankResponseLimit = 256 * 1024
const identifier = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/

export function parseResponseFormat(input: unknown) {
  if (
    !isPlainObject(input) ||
    !isPlainObject(input.columns) ||
    !isPlainObject(input.statuses) ||
    (input.delimiter !== "," &&
      input.delimiter !== ";" &&
      input.delimiter !== "\t" &&
      input.delimiter !== "|") ||
    (input.dateFormat !== "YYYY-MM-DD" &&
      input.dateFormat !== "YYYYMMDD" &&
      input.dateFormat !== "DD/MM/YYYY") ||
    (input.amountFormat !== "DECIMAL_2" && input.amountFormat !== "MINOR_UNITS")
  )
    fail(400, "Choose a supported generic UTF-8 response format")
  const columns: Partial<Record<Field, string>> = {}
  for (const [field, header] of Object.entries(input.columns)) {
    if (
      !bankResponseFields.includes(field as Field) ||
      typeof header !== "string" ||
      !header.trim() ||
      header.length > 100
    )
      fail(400, "Invalid response column mapping")
    columns[field as Field] = header.trim()
  }
  if (
    !columns.bankReference ||
    !columns.instructionReference ||
    !columns.amount ||
    !columns.currency ||
    !columns.transactionDate ||
    (!columns.status && !columns.resultCode)
  )
    fail(
      400,
      "Map transaction reference, instruction reference, amount, currency, date and status or result code",
    )
  const mapped = Object.values(columns)
  if (new Set(mapped).size !== mapped.length)
    fail(400, "Map each header only once")
  const entries = Object.entries(input.statuses)
  if (
    !entries.length ||
    entries.length > 100 ||
    entries.some(
      ([code, status]) =>
        !code.trim() ||
        code.length > 80 ||
        !statuses.includes(status as Status),
    )
  )
    fail(400, "Enter valid raw-to-normalized status mappings")
  const normalized = entries.map(
    ([code, status]) => [code.trim().toUpperCase(), status] as const,
  )
  const statusMap = Object.fromEntries(normalized) as Record<string, Status>
  if (Object.keys(statusMap).length !== entries.length)
    fail(400, "Duplicate status code")
  return {
    delimiter: input.delimiter,
    dateFormat: input.dateFormat,
    amountFormat: input.amountFormat,
    columns,
    statuses: statusMap,
  }
}

function parseDelimited(text: string, delimiter: string) {
  const records: string[][] = []
  let record: string[] = []
  let cell = ""
  let state: "open" | "quoted" | "closing" = "open"
  function endCell() {
    record.push(cell)
    if (record.length > 60) fail(422, "The CSV has too many columns")
    cell = ""
    state = "open"
  }
  function endRecord() {
    endCell()
    records.push(record)
    if (records.length > 501) fail(422, "The CSV has more than 500 data rows")
    record = []
  }
  for (let i = 0; i < text.length; i++) {
    const character = text[i]
    if (state === "quoted") {
      if (character === '"') state = "closing"
      else cell += character
    } else if (state === "closing" && character === '"') {
      cell += '"'
      state = "quoted"
    } else if (character === delimiter) {
      endCell()
    } else if (character === "\r" || character === "\n") {
      if (character === "\r" && text[i + 1] === "\n") i++
      endRecord()
    } else if (character === '"' && !cell && state === "open") {
      state = "quoted"
    } else if (state === "closing" || character === '"') {
      fail(422, "Malformed quoted CSV field")
    } else {
      cell += character
    }
  }
  if (state === "quoted") fail(422, "Unclosed quoted CSV field")
  if (record.length || cell || state === "closing") endRecord()
  return records
}

export type ResponseFormat = ReturnType<typeof parseResponseFormat>

export function readBankResponseRows(bytes: Buffer, format: ResponseFormat) {
  if (!bytes.length || bytes.length > bankResponseLimit)
    fail(413, "Provide a CSV of at most 256 KB")
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    fail(422, "Bank response must use valid UTF-8")
  }
  if (
    [...text].some(
      (character) =>
        character.charCodeAt(0) < 32 && !["\t", "\r", "\n"].includes(character),
    )
  )
    fail(422, "Bank response contains unsupported control characters")
  const [headers, ...records] = parseDelimited(text, format.delimiter)
  const names = headers?.map((header) => header.trim()) ?? []
  if (
    !records.length ||
    names.some((name) => !name) ||
    new Set(names).size !== names.length ||
    Object.values(format.columns).some((name) => !names.includes(name))
  )
    fail(
      422,
      "Provide data and all mapped columns with unique, non-empty headers",
    )
  return records.map((cells, index) => {
    const get = (field: Field) =>
      cells[names.indexOf(format.columns[field] ?? "")]?.trim() ?? ""
    const rawReference = get("bankReference")
    const rawInstruction = get("instructionReference")
    const rawOriginal = get("originalPaymentReference")
    const status = get("status") || get("resultCode")
    const classification = Object.hasOwn(format.statuses, status.toUpperCase())
      ? format.statuses[status.toUpperCase()]
      : "UNKNOWN"
    const value = get("amount")
    const amount =
      format.amountFormat === "MINOR_UNITS"
        ? /^\d{1,14}$/.test(value)
          ? value.padStart(3, "0").slice(0, -2) +
            "." +
            value.padStart(3, "0").slice(-2)
          : null
        : /^\d{1,12}(\.\d{1,2})?$/.test(value)
          ? value
          : null
    const currency = /^[A-Z]{3}$/.test(get("currency")) ? get("currency") : null
    const day = get("transactionDate")
    const date =
      format.dateFormat === "YYYYMMDD" && /^\d{8}$/.test(day)
        ? day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6)
        : format.dateFormat === "DD/MM/YYYY" &&
            /^\d{2}\/\d{2}\/\d{4}$/.test(day)
          ? day.split("/").reverse().join("-")
          : format.dateFormat === "YYYY-MM-DD"
            ? day
            : ""
    const transactionDate =
      /^\d{4}-\d{2}-\d{2}$/.test(date) && hasValidCalendarDay(date)
        ? new Date(date + "T00:00:00.000Z")
        : null
    const account = get("account")
    const bankReference =
      identifier.test(rawReference) && rawReference !== account
        ? rawReference
        : null
    const instructionReference =
      identifier.test(rawInstruction) && rawInstruction !== account
        ? rawInstruction
        : null
    const originalPaymentReference =
      identifier.test(rawOriginal) && rawOriginal !== account
        ? rawOriginal
        : null
    const issue =
      cells.length !== names.length
        ? "Column count does not match the header"
        : !bankReference ||
            (rawInstruction && !instructionReference) ||
            (rawOriginal && !originalPaymentReference)
          ? "Invalid transaction, instruction or original payment reference"
          : !amount || !currency || !transactionDate
            ? "Invalid amount, currency or transaction date"
            : null
    return {
      rowNumber: index + 2,
      bankReference,
      instructionReference,
      amount,
      currency,
      transactionDate,
      classification,
      issue,
      resultCode:
        (get("resultCode") || status) !== account &&
        /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$/.test(get("resultCode") || status)
          ? get("resultCode") || status
          : null,
      batchReference: get("batchReference"),
      originalPaymentReference,
    }
  })
}
