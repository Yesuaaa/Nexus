/**
 * Shared request-input predicates and normalizers.
 * Feature modules keep their own error types/messages; these helpers only
 * answer "is this value acceptable?" so the rules stay identical everywhere.
 */
import type { RequestParamHandler } from "express"

const recordIdPattern = /^[A-Za-z0-9_-]{1,80}$/
const uuidV4Pattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Database record IDs (cuid/uuid/slug-like): 1–80 URL-safe characters. */
export function isRecordId(value: unknown): value is string {
  return typeof value === "string" && recordIdPattern.test(value)
}

/** Client-generated idempotency keys (RFC 4122 version 4 UUIDs). */
export function isUuidV4(value: unknown): value is string {
  return typeof value === "string" && uuidV4Pattern.test(value)
}

/** Optional cursor/query value: absent, or a valid record ID. */
export function isOptionalRecordId(
  value: unknown,
): value is string | undefined {
  return value === undefined || isRecordId(value)
}

/** `router.param()` handler rejecting malformed record IDs with a 400. */
export function recordIdParam(error: string): RequestParamHandler {
  return (_request, response, next, value: string) => {
    if (!isRecordId(value)) {
      response.status(400).json({ error })
      return
    }
    next()
  }
}

export const MESSAGE_BODY_MAX_LENGTH = 4000

/** Chat message text: non-blank, at most 4,000 characters, no NUL bytes. */
export function isMessageBody(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Boolean(value.trim()) &&
    value.length <= MESSAGE_BODY_MAX_LENGTH &&
    !value.includes("\u0000")
  )
}

/** A JSON object body (not null, not an array). */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

/** Trimmed, lower-cased email with a dotted domain, or undefined. */
export function normalizedEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const email = value.trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return undefined
  return email
}

/**
 * Person names: starts with a Unicode letter, then letters, combining marks
 * (an accent typed separately, Devanagari or Thai vowel signs), spaces,
 * periods, apostrophes (' or ’) and hyphens. Test the `normalizePersonName`
 * form. Same rule as the web registration, employee and profile forms
 * (`NAME_PATTERN` in `apps/web/src/lib/validation.ts`).
 */
export const personNamePattern = /^\p{L}[\p{L}\p{M} .'’-]*$/u

export function isPersonName(value: string): boolean {
  return personNamePattern.test(value)
}

/**
 * Trimmed NFC form of a name, so "José" typed with a combining accent is
 * validated and stored like the precomposed spelling.
 */
export function normalizePersonName(value: string): string {
  return value.normalize("NFC").trim()
}

/**
 * Job titles: at least one letter, plus letters, combining marks, any Unicode
 * number (e.g. 2, Ⅱ), spaces and common title punctuation
 * (. , : ' ’ & / ( ) + # _ - – —), e.g. "UI/UX Designer", "C++ Developer",
 * "Engineer II – Platform", "QA_Lead". Same rule as the web employee and
 * department member forms (`JOB_TITLE_PATTERN`).
 */
export const jobTitlePattern =
  /^(?=.*\p{L})[\p{L}\p{M}\p{N} .,:'’&/()+#_–—-]+$/u

export function isJobTitle(value: string): boolean {
  return jobTitlePattern.test(value)
}

/** Generic contact number (registration, clients, accounts, profile). */
export const contactNumberPattern = /^\+?[0-9][0-9\s-]{6,19}$/
/** Employee records: 11-digit PH mobile number starting with 09 or 08. */
export const employeeMobileNumberPattern = /^0[89]\d{9}$/

export function isContactNumber(value: string): boolean {
  return contactNumberPattern.test(value)
}

export function isEmployeeMobileNumber(value: string): boolean {
  return employeeMobileNumberPattern.test(value)
}

/**
 * ISO date-time whose calendar date exists. `Date.parse` alone rolls
 * impossible dates over, reading Feb 30 as Mar 1.
 */
export function isCalendarDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T/.exec(value)
  if (!match || !Number.isFinite(Date.parse(value))) return false
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** A place may be plain text, but a web link must pass `safeHttpsUrl`. */
export function isMeetingLocation(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return !/^https?:$/.test(protocol) || safeHttpsUrl(value) !== null
  } catch {
    return true
  }
}

export const meetingLocationMessage =
  "Use a meeting link that starts with https:// and has no username or password, or enter a place."

/** Normalized `https:` URL without embedded credentials, or null. */
export function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null
  } catch {
    return null
  }
}
