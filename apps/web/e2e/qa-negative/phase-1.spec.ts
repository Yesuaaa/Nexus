/**
 * Phase 1 UI negative tests. Run from the repository root:
 * pnpm --filter @nexus/web exec playwright test qa-negative/phase-1.spec.ts --workers=2 --reporter=list,html
 * Open the report: pnpm --filter @nexus/web exec playwright show-report
 *
 * Uses the existing production-build Playwright server and isolated browser API
 * fixtures. No real accounts, mail, model calls, or database writes are used.
 * Refuses live mode. Do not point NEXUS_E2E_BASE_URL at a deployed application.
 *
 * Local validation cases assert ZERO mutation requests plus visible error text.
 * Rejection cases explicitly stub a failed API response and assert the attempted
 * operation did not complete; these test UI error handling, not backend validation.
 * Text controls always produce strings: numeric/nontext-looking input is tested
 * as text. There are no Phase 1 file controls. Valid punctuation/emoji in strong
 * passwords is not incorrectly treated as forbidden content.
 *
 * inject=true cases use the native value setter and a bubbling input event to
 * exercise oversized values beyond input maxlength, without removing constraints.
 * These are labelled constraint-bypass diagnostics, not normal typing/paste.
 * No expected failures/skips: missing product validation remains a real failure.
 * QA documentation IDs are one-to-one with the cases array below; Result/Fix
 * remain Pending so the user can record their own execution afterward.
 */
import { expect, test, type Locator, type Page } from "@playwright/test"
import type { Employee } from "../../src/features/employees/api/employees-api"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
  storedTokens,
} from "../regression-support"

configureRegressionTest()
test.use({ reducedMotion: "reduce" })
test.beforeAll(() => {
  if (process.env.NEXUS_E2E_LIVE === "1")
    throw new Error(
      "Phase 1 negative tests require isolated fixtures, not live mode.",
    )
})
test.beforeEach(async ({ page, baseURL }) => {
  if (
    !baseURL ||
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseURL).hostname)
  )
    throw new Error("Phase 1 UI fixtures require a local loopback baseURL.")
  await page.addInitScript(() =>
    localStorage.setItem("exp-auth-language", "en"),
  )
})

type Form =
  | "login"
  | "register"
  | "recovery"
  | "reset"
  | "code"
  | "client-create"
  | "client-edit"
  | "employee-create"
  | "employee-edit"
  | "admin-edit"
  | "client-reset"
  | "admin-reset"
  | "login-create"
  | "self-password"
type Scenario = {
  id: string
  screen: string
  problem: string
  form: Form
  field: string
  value: string
  error: string
  path?: string
  inject?: boolean
  reject?: boolean
}

// CASES_START
const cases: readonly Scenario[] = [
  {
    id: "NEG-UI-P1-001",
    screen: "Client sign-in",
    problem: "Empty email",
    form: "login",
    field: "email",
    value: "",
    error: "Enter your email address.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-002",
    screen: "Client sign-in",
    problem: "Whitespace email",
    form: "login",
    field: "email",
    value: "   ",
    error: "Enter your email address.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-003",
    screen: "Client sign-in",
    problem: "Numeric text in email",
    form: "login",
    field: "email",
    value: "12345",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-004",
    screen: "Client sign-in",
    problem: "Malformed email",
    form: "login",
    field: "email",
    value: "not-an-email",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-005",
    screen: "Client sign-in",
    problem: "Script string in email",
    form: "login",
    field: "email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-006",
    screen: "Client sign-in",
    problem: "SQL-like string in email",
    form: "login",
    field: "email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-007",
    screen: "Client sign-in",
    problem: "Emoji email",
    form: "login",
    field: "email",
    value: "??",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-008",
    screen: "Client sign-in",
    problem: "Email exceeds 254 characters",
    form: "login",
    field: "email",
    value: "@email255",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/login",
    inject: true,
  },
  {
    id: "NEG-UI-P1-009",
    screen: "Client sign-in",
    problem: "Empty password",
    form: "login",
    field: "password",
    value: "",
    error: "Enter your password.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-010",
    screen: "Client sign-in",
    problem: "Password exceeds 1024 bytes",
    form: "login",
    field: "password",
    value: "@password1025",
    error: "Password is too long. Use fewer characters.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-011",
    screen: "Client sign-in",
    problem: "Multibyte password exceeds 1024 bytes",
    form: "login",
    field: "password",
    value: "@passwordUnicode1025",
    error: "Password is too long. Use fewer characters.",
    path: "/login",
  },
  {
    id: "NEG-UI-P1-012",
    screen: "Client sign-in",
    problem: "Whitespace-only password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "   ",
    error: "Email or password is incorrect. Please try again.",
    path: "/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-013",
    screen: "Client sign-in",
    problem: "Script-looking password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "<script>alert(1)</script>",
    error: "Email or password is incorrect. Please try again.",
    path: "/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-014",
    screen: "Client sign-in",
    problem: "SQL-looking password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "' OR 1=1 --",
    error: "Email or password is incorrect. Please try again.",
    path: "/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-015",
    screen: "Client sign-in",
    problem: "Emoji-only password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "??",
    error: "Email or password is incorrect. Please try again.",
    path: "/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-016",
    screen: "Workforce sign-in",
    problem: "Empty email",
    form: "login",
    field: "email",
    value: "",
    error: "Enter your email address.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-017",
    screen: "Workforce sign-in",
    problem: "Whitespace email",
    form: "login",
    field: "email",
    value: "   ",
    error: "Enter your email address.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-018",
    screen: "Workforce sign-in",
    problem: "Numeric text in email",
    form: "login",
    field: "email",
    value: "12345",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-019",
    screen: "Workforce sign-in",
    problem: "Malformed email",
    form: "login",
    field: "email",
    value: "not-an-email",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-020",
    screen: "Workforce sign-in",
    problem: "Script string in email",
    form: "login",
    field: "email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-021",
    screen: "Workforce sign-in",
    problem: "SQL-like string in email",
    form: "login",
    field: "email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-022",
    screen: "Workforce sign-in",
    problem: "Emoji email",
    form: "login",
    field: "email",
    value: "??",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-023",
    screen: "Workforce sign-in",
    problem: "Email exceeds 254 characters",
    form: "login",
    field: "email",
    value: "@email255",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/internal/login",
    inject: true,
  },
  {
    id: "NEG-UI-P1-024",
    screen: "Workforce sign-in",
    problem: "Empty password",
    form: "login",
    field: "password",
    value: "",
    error: "Enter your password.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-025",
    screen: "Workforce sign-in",
    problem: "Password exceeds 1024 bytes",
    form: "login",
    field: "password",
    value: "@password1025",
    error: "Password is too long. Use fewer characters.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-026",
    screen: "Workforce sign-in",
    problem: "Multibyte password exceeds 1024 bytes",
    form: "login",
    field: "password",
    value: "@passwordUnicode1025",
    error: "Password is too long. Use fewer characters.",
    path: "/internal/login",
  },
  {
    id: "NEG-UI-P1-027",
    screen: "Workforce sign-in",
    problem: "Whitespace-only password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "   ",
    error: "Email or password is incorrect. Please try again.",
    path: "/internal/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-028",
    screen: "Workforce sign-in",
    problem: "Script-looking password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "<script>alert(1)</script>",
    error: "Email or password is incorrect. Please try again.",
    path: "/internal/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-029",
    screen: "Workforce sign-in",
    problem: "SQL-looking password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "' OR 1=1 --",
    error: "Email or password is incorrect. Please try again.",
    path: "/internal/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-030",
    screen: "Workforce sign-in",
    problem: "Emoji-only password rejected as credentials (stubbed 401)",
    form: "login",
    field: "password",
    value: "??",
    error: "Email or password is incorrect. Please try again.",
    path: "/internal/login",
    reject: true,
  },
  {
    id: "NEG-UI-P1-031",
    screen: "Registration",
    problem: "Empty first name",
    form: "register",
    field: "first-name",
    value: "",
    error: "Enter your first name.",
  },
  {
    id: "NEG-UI-P1-032",
    screen: "Registration",
    problem: "Whitespace first name",
    form: "register",
    field: "first-name",
    value: "   ",
    error: "Enter your first name.",
  },
  {
    id: "NEG-UI-P1-033",
    screen: "Registration",
    problem: "Numeric first name",
    form: "register",
    field: "first-name",
    value: "12345",
    error: "Enter your first name.",
  },
  {
    id: "NEG-UI-P1-034",
    screen: "Registration",
    problem: "Script string first name",
    form: "register",
    field: "first-name",
    value: "<script>alert(1)</script>",
    error:
      "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
  },
  {
    id: "NEG-UI-P1-035",
    screen: "Registration",
    problem: "SQL-like string first name",
    form: "register",
    field: "first-name",
    value: "' OR 1=1 --",
    error:
      "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
  },
  {
    id: "NEG-UI-P1-036",
    screen: "Registration",
    problem: "Emoji first name",
    form: "register",
    field: "first-name",
    value: "??",
    error: "Enter your first name.",
  },
  {
    id: "NEG-UI-P1-037",
    screen: "Registration",
    problem: "Combined name exceeds 100 characters first name",
    form: "register",
    field: "first-name",
    value: "@nameCombined101",
    error: "First and last name together must be 100 characters or fewer.",
  },
  {
    id: "NEG-UI-P1-038",
    screen: "Registration",
    problem: "Empty last name",
    form: "register",
    field: "last-name",
    value: "",
    error: "Enter your last name.",
  },
  {
    id: "NEG-UI-P1-039",
    screen: "Registration",
    problem: "Whitespace last name",
    form: "register",
    field: "last-name",
    value: "   ",
    error: "Enter your last name.",
  },
  {
    id: "NEG-UI-P1-040",
    screen: "Registration",
    problem: "Numeric last name",
    form: "register",
    field: "last-name",
    value: "12345",
    error: "Enter your last name.",
  },
  {
    id: "NEG-UI-P1-041",
    screen: "Registration",
    problem: "Script string last name",
    form: "register",
    field: "last-name",
    value: "<script>alert(1)</script>",
    error:
      "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
  },
  {
    id: "NEG-UI-P1-042",
    screen: "Registration",
    problem: "SQL-like string last name",
    form: "register",
    field: "last-name",
    value: "' OR 1=1 --",
    error:
      "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
  },
  {
    id: "NEG-UI-P1-043",
    screen: "Registration",
    problem: "Emoji last name",
    form: "register",
    field: "last-name",
    value: "??",
    error: "Enter your last name.",
  },
  {
    id: "NEG-UI-P1-044",
    screen: "Registration",
    problem: "Combined name exceeds 100 characters last name",
    form: "register",
    field: "last-name",
    value: "@nameCombined101",
    error: "First and last name together must be 100 characters or fewer.",
  },
  {
    id: "NEG-UI-P1-045",
    screen: "Registration",
    problem: "Empty contact",
    form: "register",
    field: "contact-number",
    value: "",
    error: "Enter your contact number.",
  },
  {
    id: "NEG-UI-P1-046",
    screen: "Registration",
    problem: "Whitespace contact",
    form: "register",
    field: "contact-number",
    value: "   ",
    error: "Enter your contact number.",
  },
  {
    id: "NEG-UI-P1-047",
    screen: "Registration",
    problem: "Letters in contact",
    form: "register",
    field: "contact-number",
    value: "abcdefghijk",
    error: "Enter your contact number.",
  },
  {
    id: "NEG-UI-P1-048",
    screen: "Registration",
    problem: "Ten-digit contact",
    form: "register",
    field: "contact-number",
    value: "0912345678",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-049",
    screen: "Registration",
    problem: "Twelve-digit contact",
    form: "register",
    field: "contact-number",
    value: "091234567890",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-050",
    screen: "Registration",
    problem: "Invalid mobile prefix",
    form: "register",
    field: "contact-number",
    value: "07123456789",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-051",
    screen: "Registration",
    problem: "Negative contact",
    form: "register",
    field: "contact-number",
    value: "-1",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-052",
    screen: "Registration",
    problem: "Zero contact",
    form: "register",
    field: "contact-number",
    value: "0",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-053",
    screen: "Registration",
    problem: "Script contact",
    form: "register",
    field: "contact-number",
    value: "<script>alert(1)</script>",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-054",
    screen: "Registration",
    problem: "SQL-like contact",
    form: "register",
    field: "contact-number",
    value: "' OR 1=1 --",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-055",
    screen: "Registration",
    problem: "Emoji contact",
    form: "register",
    field: "contact-number",
    value: "??",
    error: "Enter your contact number.",
  },
  {
    id: "NEG-UI-P1-056",
    screen: "Registration",
    problem: "Empty email",
    form: "register",
    field: "email",
    value: "",
    error: "Enter your email address.",
  },
  {
    id: "NEG-UI-P1-057",
    screen: "Registration",
    problem: "Whitespace email",
    form: "register",
    field: "email",
    value: "   ",
    error: "Enter your email address.",
  },
  {
    id: "NEG-UI-P1-058",
    screen: "Registration",
    problem: "Numeric email",
    form: "register",
    field: "email",
    value: "12345",
    error: "Enter a valid email address, such as name@example.com.",
  },
  {
    id: "NEG-UI-P1-059",
    screen: "Registration",
    problem: "Undotted email domain",
    form: "register",
    field: "email",
    value: "x@localhost",
    error: "Enter a valid email address, such as name@example.com.",
  },
  {
    id: "NEG-UI-P1-060",
    screen: "Registration",
    problem: "Script email",
    form: "register",
    field: "email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address, such as name@example.com.",
  },
  {
    id: "NEG-UI-P1-061",
    screen: "Registration",
    problem: "SQL-like email",
    form: "register",
    field: "email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address, such as name@example.com.",
  },
  {
    id: "NEG-UI-P1-062",
    screen: "Registration",
    problem: "Emoji email",
    form: "register",
    field: "email",
    value: "??@example.com",
    error: "Enter a valid email address, such as name@example.com.",
  },
  {
    id: "NEG-UI-P1-063",
    screen: "Registration",
    problem: "Email exceeds 254 characters",
    form: "register",
    field: "email",
    value: "@email255",
    error: "Enter a valid email address, such as name@example.com.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-064",
    screen: "Registration",
    problem: "Empty password",
    form: "register",
    field: "password",
    value: "",
    error: "Enter your password.",
  },
  {
    id: "NEG-UI-P1-065",
    screen: "Registration",
    problem: "Whitespace password",
    form: "register",
    field: "password",
    value: "   ",
    error: "Use at least 12 characters for your password.",
  },
  {
    id: "NEG-UI-P1-066",
    screen: "Registration",
    problem: "Eleven-character password",
    form: "register",
    field: "password",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters for your password.",
  },
  {
    id: "NEG-UI-P1-067",
    screen: "Registration",
    problem: "Missing uppercase",
    form: "register",
    field: "password",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-068",
    screen: "Registration",
    problem: "Missing lowercase",
    form: "register",
    field: "password",
    value: "UPPERCASE123!",
    error: "Include at least one lowercase letter.",
  },
  {
    id: "NEG-UI-P1-069",
    screen: "Registration",
    problem: "Missing number",
    form: "register",
    field: "password",
    value: "PasswordLong!",
    error: "Include at least one number.",
  },
  {
    id: "NEG-UI-P1-070",
    screen: "Registration",
    problem: "Missing special character",
    form: "register",
    field: "password",
    value: "PasswordLong123",
    error: "Include at least one special character.",
  },
  {
    id: "NEG-UI-P1-071",
    screen: "Registration",
    problem: "Numeric-only password",
    form: "register",
    field: "password",
    value: "123456789012",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-072",
    screen: "Registration",
    problem: "Script-only password fails composition",
    form: "register",
    field: "password",
    value: "<script>alert(1)</script>",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-073",
    screen: "Registration",
    problem: "SQL-like password fails length",
    form: "register",
    field: "password",
    value: "' OR 1=1 --",
    error: "Use at least 12 characters for your password.",
  },
  {
    id: "NEG-UI-P1-074",
    screen: "Registration",
    problem: "Emoji-only password fails composition",
    form: "register",
    field: "password",
    value: "????????????????????????",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-075",
    screen: "Registration",
    problem: "Password exceeds 1024 bytes",
    form: "register",
    field: "password",
    value: "@password1025",
    error: "Password is too long. Use fewer characters.",
  },
  {
    id: "NEG-UI-P1-076",
    screen: "Registration",
    problem: "Multibyte password exceeds 1024 bytes",
    form: "register",
    field: "password",
    value: "@passwordUnicode1025",
    error: "Password is too long. Use fewer characters.",
  },
  {
    id: "NEG-UI-P1-077",
    screen: "Registration",
    problem: "Empty confirmation",
    form: "register",
    field: "confirm-password",
    value: "",
    error: "Confirm your password.",
  },
  {
    id: "NEG-UI-P1-078",
    screen: "Registration",
    problem: "Whitespace confirmation",
    form: "register",
    field: "confirm-password",
    value: "   ",
    error: "Passwords do not match. Enter the same password.",
  },
  {
    id: "NEG-UI-P1-079",
    screen: "Registration",
    problem: "Mismatched confirmation",
    form: "register",
    field: "confirm-password",
    value: "WrongPassword123!",
    error: "Passwords do not match. Enter the same password.",
  },
  {
    id: "NEG-UI-P1-080",
    screen: "Registration",
    problem: "Script confirmation",
    form: "register",
    field: "confirm-password",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match. Enter the same password.",
  },
  {
    id: "NEG-UI-P1-081",
    screen: "Registration",
    problem: "Emoji confirmation",
    form: "register",
    field: "confirm-password",
    value: "??",
    error: "Passwords do not match. Enter the same password.",
  },
  {
    id: "NEG-UI-P1-082",
    screen: "Client password recovery",
    problem: "Empty email",
    form: "recovery",
    field: "recovery-email",
    value: "",
    error: "Enter your email address.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-083",
    screen: "Client password recovery",
    problem: "Whitespace email",
    form: "recovery",
    field: "recovery-email",
    value: "   ",
    error: "Enter your email address.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-084",
    screen: "Client password recovery",
    problem: "Numeric email",
    form: "recovery",
    field: "recovery-email",
    value: "12345",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-085",
    screen: "Client password recovery",
    problem: "Malformed email",
    form: "recovery",
    field: "recovery-email",
    value: "broken@",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-086",
    screen: "Client password recovery",
    problem: "Script email",
    form: "recovery",
    field: "recovery-email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-087",
    screen: "Client password recovery",
    problem: "SQL-like email",
    form: "recovery",
    field: "recovery-email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-088",
    screen: "Client password recovery",
    problem: "Emoji email",
    form: "recovery",
    field: "recovery-email",
    value: "??",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
  },
  {
    id: "NEG-UI-P1-089",
    screen: "Client password recovery",
    problem: "Email exceeds 254 characters",
    form: "recovery",
    field: "recovery-email",
    value: "@email255",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password",
    inject: true,
  },
  {
    id: "NEG-UI-P1-090",
    screen: "Workforce password recovery",
    problem: "Empty email",
    form: "recovery",
    field: "recovery-email",
    value: "",
    error: "Enter your email address.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-091",
    screen: "Workforce password recovery",
    problem: "Whitespace email",
    form: "recovery",
    field: "recovery-email",
    value: "   ",
    error: "Enter your email address.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-092",
    screen: "Workforce password recovery",
    problem: "Numeric email",
    form: "recovery",
    field: "recovery-email",
    value: "12345",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-093",
    screen: "Workforce password recovery",
    problem: "Malformed email",
    form: "recovery",
    field: "recovery-email",
    value: "broken@",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-094",
    screen: "Workforce password recovery",
    problem: "Script email",
    form: "recovery",
    field: "recovery-email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-095",
    screen: "Workforce password recovery",
    problem: "SQL-like email",
    form: "recovery",
    field: "recovery-email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-096",
    screen: "Workforce password recovery",
    problem: "Emoji email",
    form: "recovery",
    field: "recovery-email",
    value: "??",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
  },
  {
    id: "NEG-UI-P1-097",
    screen: "Workforce password recovery",
    problem: "Email exceeds 254 characters",
    form: "recovery",
    field: "recovery-email",
    value: "@email255",
    error: "Enter a valid email address, such as name@example.com.",
    path: "/forgot-password?portal=workforce",
    inject: true,
  },
  {
    id: "NEG-UI-P1-098",
    screen: "Client password reset",
    problem: "Empty password",
    form: "reset",
    field: "reset-password",
    value: "",
    error: "Enter your password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-099",
    screen: "Client password reset",
    problem: "Whitespace password",
    form: "reset",
    field: "reset-password",
    value: "   ",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-100",
    screen: "Client password reset",
    problem: "Eleven-character password",
    form: "reset",
    field: "reset-password",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-101",
    screen: "Client password reset",
    problem: "Missing uppercase",
    form: "reset",
    field: "reset-password",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-102",
    screen: "Client password reset",
    problem: "Missing lowercase",
    form: "reset",
    field: "reset-password",
    value: "UPPERCASE123!",
    error: "Include at least one lowercase letter.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-103",
    screen: "Client password reset",
    problem: "Missing number",
    form: "reset",
    field: "reset-password",
    value: "PasswordLong!",
    error: "Include at least one number.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-104",
    screen: "Client password reset",
    problem: "Missing special character",
    form: "reset",
    field: "reset-password",
    value: "PasswordLong123",
    error: "Include at least one special character.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-105",
    screen: "Client password reset",
    problem: "Numeric-only password",
    form: "reset",
    field: "reset-password",
    value: "123456789012",
    error: "Include at least one capital letter.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-106",
    screen: "Client password reset",
    problem: "Script-only password fails composition",
    form: "reset",
    field: "reset-password",
    value: "<script>alert(1)</script>",
    error: "Include at least one capital letter.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-107",
    screen: "Client password reset",
    problem: "SQL-like password fails length",
    form: "reset",
    field: "reset-password",
    value: "' OR 1=1 --",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-108",
    screen: "Client password reset",
    problem: "Emoji-only password fails composition",
    form: "reset",
    field: "reset-password",
    value: "????????????????????????",
    error: "Include at least one capital letter.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-109",
    screen: "Client password reset",
    problem: "Password exceeds 1024 bytes",
    form: "reset",
    field: "reset-password",
    value: "@password1025",
    error: "Password is too long. Use fewer characters.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-110",
    screen: "Client password reset",
    problem: "Multibyte password exceeds 1024 bytes",
    form: "reset",
    field: "reset-password",
    value: "@passwordUnicode1025",
    error: "Password is too long. Use fewer characters.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-111",
    screen: "Client password reset",
    problem: "Empty confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "",
    error: "Confirm your password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-112",
    screen: "Client password reset",
    problem: "Whitespace confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "   ",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-113",
    screen: "Client password reset",
    problem: "Mismatched confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "WrongPassword123!",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-114",
    screen: "Client password reset",
    problem: "Script confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-115",
    screen: "Client password reset",
    problem: "Emoji confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "??",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-116",
    screen: "Client password reset",
    problem: "Missing token",
    form: "reset",
    field: "token",
    value: "",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=",
  },
  {
    id: "NEG-UI-P1-117",
    screen: "Client password reset",
    problem: "Whitespace token",
    form: "reset",
    field: "token",
    value: "   ",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=%20%20%20",
  },
  {
    id: "NEG-UI-P1-118",
    screen: "Client password reset",
    problem: "Short token",
    form: "reset",
    field: "token",
    value: "123",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=123",
  },
  {
    id: "NEG-UI-P1-119",
    screen: "Client password reset",
    problem: "Overlong token",
    form: "reset",
    field: "token",
    value: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-120",
    screen: "Client password reset",
    problem: "Script token",
    form: "reset",
    field: "token",
    value: "<script>alert(1)</script>",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=%3Cscript%3Ealert%281%29%3C/script%3E",
  },
  {
    id: "NEG-UI-P1-121",
    screen: "Client password reset",
    problem: "SQL-like token",
    form: "reset",
    field: "token",
    value: "' OR 1=1 --",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=%27%20OR%201%3D1%20--",
  },
  {
    id: "NEG-UI-P1-122",
    screen: "Client password reset",
    problem: "Emoji token",
    form: "reset",
    field: "token",
    value: "??",
    error: "This reset link is invalid or expired.",
    path: "/reset-password#token=%3F%3F",
  },
  {
    id: "NEG-UI-P1-123",
    screen: "Workforce password reset",
    problem: "Empty password",
    form: "reset",
    field: "reset-password",
    value: "",
    error: "Enter your password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-124",
    screen: "Workforce password reset",
    problem: "Whitespace password",
    form: "reset",
    field: "reset-password",
    value: "   ",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-125",
    screen: "Workforce password reset",
    problem: "Eleven-character password",
    form: "reset",
    field: "reset-password",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-126",
    screen: "Workforce password reset",
    problem: "Missing uppercase",
    form: "reset",
    field: "reset-password",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-127",
    screen: "Workforce password reset",
    problem: "Missing lowercase",
    form: "reset",
    field: "reset-password",
    value: "UPPERCASE123!",
    error: "Include at least one lowercase letter.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-128",
    screen: "Workforce password reset",
    problem: "Missing number",
    form: "reset",
    field: "reset-password",
    value: "PasswordLong!",
    error: "Include at least one number.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-129",
    screen: "Workforce password reset",
    problem: "Missing special character",
    form: "reset",
    field: "reset-password",
    value: "PasswordLong123",
    error: "Include at least one special character.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-130",
    screen: "Workforce password reset",
    problem: "Numeric-only password",
    form: "reset",
    field: "reset-password",
    value: "123456789012",
    error: "Include at least one capital letter.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-131",
    screen: "Workforce password reset",
    problem: "Script-only password fails composition",
    form: "reset",
    field: "reset-password",
    value: "<script>alert(1)</script>",
    error: "Include at least one capital letter.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-132",
    screen: "Workforce password reset",
    problem: "SQL-like password fails length",
    form: "reset",
    field: "reset-password",
    value: "' OR 1=1 --",
    error: "Use at least 12 characters for your password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-133",
    screen: "Workforce password reset",
    problem: "Emoji-only password fails composition",
    form: "reset",
    field: "reset-password",
    value: "????????????????????????",
    error: "Include at least one capital letter.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-134",
    screen: "Workforce password reset",
    problem: "Password exceeds 1024 bytes",
    form: "reset",
    field: "reset-password",
    value: "@password1025",
    error: "Password is too long. Use fewer characters.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-135",
    screen: "Workforce password reset",
    problem: "Multibyte password exceeds 1024 bytes",
    form: "reset",
    field: "reset-password",
    value: "@passwordUnicode1025",
    error: "Password is too long. Use fewer characters.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-136",
    screen: "Workforce password reset",
    problem: "Empty confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "",
    error: "Confirm your password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-137",
    screen: "Workforce password reset",
    problem: "Whitespace confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "   ",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-138",
    screen: "Workforce password reset",
    problem: "Mismatched confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "WrongPassword123!",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-139",
    screen: "Workforce password reset",
    problem: "Script confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-140",
    screen: "Workforce password reset",
    problem: "Emoji confirmation",
    form: "reset",
    field: "confirm-reset-password",
    value: "??",
    error: "Passwords do not match. Enter the same password.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-141",
    screen: "Workforce password reset",
    problem: "Missing token",
    form: "reset",
    field: "token",
    value: "",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=",
  },
  {
    id: "NEG-UI-P1-142",
    screen: "Workforce password reset",
    problem: "Whitespace token",
    form: "reset",
    field: "token",
    value: "   ",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=%20%20%20",
  },
  {
    id: "NEG-UI-P1-143",
    screen: "Workforce password reset",
    problem: "Short token",
    form: "reset",
    field: "token",
    value: "123",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=123",
  },
  {
    id: "NEG-UI-P1-144",
    screen: "Workforce password reset",
    problem: "Overlong token",
    form: "reset",
    field: "token",
    value: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  },
  {
    id: "NEG-UI-P1-145",
    screen: "Workforce password reset",
    problem: "Script token",
    form: "reset",
    field: "token",
    value: "<script>alert(1)</script>",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=%3Cscript%3Ealert%281%29%3C/script%3E",
  },
  {
    id: "NEG-UI-P1-146",
    screen: "Workforce password reset",
    problem: "SQL-like token",
    form: "reset",
    field: "token",
    value: "' OR 1=1 --",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=%27%20OR%201%3D1%20--",
  },
  {
    id: "NEG-UI-P1-147",
    screen: "Workforce password reset",
    problem: "Emoji token",
    form: "reset",
    field: "token",
    value: "??",
    error: "This reset link is invalid or expired.",
    path: "/reset-password?portal=workforce#token=%3F%3F",
  },
  {
    id: "NEG-UI-P1-148",
    screen: "Registration email verification",
    problem: "Empty verification code",
    form: "code",
    field: "verification-code",
    value: "",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-149",
    screen: "Registration email verification",
    problem: "Whitespace verification code",
    form: "code",
    field: "verification-code",
    value: "   ",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-150",
    screen: "Registration email verification",
    problem: "Alphabetic verification code",
    form: "code",
    field: "verification-code",
    value: "abc",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-151",
    screen: "Registration email verification",
    problem: "Five-digit verification code",
    form: "code",
    field: "verification-code",
    value: "12345",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-152",
    screen: "Registration email verification",
    problem: "Negative verification code",
    form: "code",
    field: "verification-code",
    value: "-1",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-153",
    screen: "Registration email verification",
    problem: "Single-zero verification code",
    form: "code",
    field: "verification-code",
    value: "0",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-154",
    screen: "Registration email verification",
    problem: "Script verification code",
    form: "code",
    field: "verification-code",
    value: "<script>alert(1)</script>",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-155",
    screen: "Registration email verification",
    problem: "SQL-like verification code",
    form: "code",
    field: "verification-code",
    value: "' OR 1=1 --",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-156",
    screen: "Registration email verification",
    problem: "Emoji verification code",
    form: "code",
    field: "verification-code",
    value: "??",
    error: "Enter the six-digit verification code.",
  },
  {
    id: "NEG-UI-P1-157",
    screen: "Registration email verification",
    problem: "Invalid six-digit code (stubbed rejection)",
    form: "code",
    field: "verification-code",
    value: "000000",
    error: "This code is invalid or expired. Check the code or send a new one.",
    reject: true,
  },
  {
    id: "NEG-UI-P1-158",
    screen: "Create client account",
    problem: "Empty name",
    form: "client-create",
    field: "client-name",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-159",
    screen: "Create client account",
    problem: "Whitespace name",
    form: "client-create",
    field: "client-name",
    value: "   ",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-160",
    screen: "Create client account",
    problem: "One-character name",
    form: "client-create",
    field: "client-name",
    value: "A",
    error: "Enter a name with at least 2 characters.",
  },
  {
    id: "NEG-UI-P1-161",
    screen: "Create client account",
    problem: "Numeric name",
    form: "client-create",
    field: "client-name",
    value: "123",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-162",
    screen: "Create client account",
    problem: "Script name",
    form: "client-create",
    field: "client-name",
    value: "<script>alert(1)</script>",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-163",
    screen: "Create client account",
    problem: "SQL-like name",
    form: "client-create",
    field: "client-name",
    value: "' OR 1=1 --",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-164",
    screen: "Create client account",
    problem: "Emoji name",
    form: "client-create",
    field: "client-name",
    value: "??",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-165",
    screen: "Create client account",
    problem: "Oversized name (constraint bypass)",
    form: "client-create",
    field: "client-name",
    value: "@name101",
    error: "Enter no more than 100 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-166",
    screen: "Create client account",
    problem: "Empty email",
    form: "client-create",
    field: "client-email",
    value: "",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-167",
    screen: "Create client account",
    problem: "Whitespace email",
    form: "client-create",
    field: "client-email",
    value: "   ",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-168",
    screen: "Create client account",
    problem: "Numeric email",
    form: "client-create",
    field: "client-email",
    value: "123",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-169",
    screen: "Create client account",
    problem: "Malformed email",
    form: "client-create",
    field: "client-email",
    value: "bad@",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-170",
    screen: "Create client account",
    problem: "Local email part exceeds 64 characters",
    form: "client-create",
    field: "client-email",
    value: "@local65",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-171",
    screen: "Create client account",
    problem: "Script email",
    form: "client-create",
    field: "client-email",
    value: "<script>alert(1)</script>",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-172",
    screen: "Create client account",
    problem: "SQL-like email",
    form: "client-create",
    field: "client-email",
    value: "' OR 1=1 --",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-173",
    screen: "Create client account",
    problem: "Emoji email",
    form: "client-create",
    field: "client-email",
    value: "??@example.com",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-174",
    screen: "Create client account",
    problem: "Empty contact",
    form: "client-create",
    field: "client-contact",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-175",
    screen: "Create client account",
    problem: "Whitespace contact",
    form: "client-create",
    field: "client-contact",
    value: "   ",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-176",
    screen: "Create client account",
    problem: "Alphabetic contact",
    form: "client-create",
    field: "client-contact",
    value: "abcdefghijk",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-177",
    screen: "Create client account",
    problem: "Ten-digit contact",
    form: "client-create",
    field: "client-contact",
    value: "0912345678",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-178",
    screen: "Create client account",
    problem: "Invalid mobile prefix",
    form: "client-create",
    field: "client-contact",
    value: "07123456789",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-179",
    screen: "Create client account",
    problem: "Negative contact",
    form: "client-create",
    field: "client-contact",
    value: "-1",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-180",
    screen: "Create client account",
    problem: "Zero contact",
    form: "client-create",
    field: "client-contact",
    value: "0",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-181",
    screen: "Create client account",
    problem: "Script contact",
    form: "client-create",
    field: "client-contact",
    value: "<script>alert(1)</script>",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-182",
    screen: "Create client account",
    problem: "SQL-like contact",
    form: "client-create",
    field: "client-contact",
    value: "' OR 1=1 --",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-183",
    screen: "Create client account",
    problem: "Emoji contact",
    form: "client-create",
    field: "client-contact",
    value: "??",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-184",
    screen: "Create client account",
    problem: "Empty initial password",
    form: "client-create",
    field: "client-password",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-185",
    screen: "Create client account",
    problem: "Whitespace initial password",
    form: "client-create",
    field: "client-password",
    value: "   ",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-186",
    screen: "Create client account",
    problem: "Short initial password",
    form: "client-create",
    field: "client-password",
    value: "Abcdefgh1!x",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-187",
    screen: "Create client account",
    problem: "Initial password missing uppercase",
    form: "client-create",
    field: "client-password",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-188",
    screen: "Create client account",
    problem: "Initial password missing lowercase",
    form: "client-create",
    field: "client-password",
    value: "UPPERCASE123!",
    error: "Include at least one lowercase letter.",
  },
  {
    id: "NEG-UI-P1-189",
    screen: "Create client account",
    problem: "Initial password missing digit",
    form: "client-create",
    field: "client-password",
    value: "PasswordLong!",
    error: "Include at least one number.",
  },
  {
    id: "NEG-UI-P1-190",
    screen: "Create client account",
    problem: "Initial password missing symbol",
    form: "client-create",
    field: "client-password",
    value: "PasswordLong123",
    error: "Include at least one special character.",
  },
  {
    id: "NEG-UI-P1-191",
    screen: "Create client account",
    problem: "Oversized initial password (constraint bypass)",
    form: "client-create",
    field: "client-password",
    value: "@password1025",
    error: "Password is too long.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-192",
    screen: "Edit client account",
    problem: "Empty name",
    form: "client-edit",
    field: "client-name",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-193",
    screen: "Edit client account",
    problem: "Whitespace name",
    form: "client-edit",
    field: "client-name",
    value: "   ",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-194",
    screen: "Edit client account",
    problem: "One-character name",
    form: "client-edit",
    field: "client-name",
    value: "A",
    error: "Enter a name with at least 2 characters.",
  },
  {
    id: "NEG-UI-P1-195",
    screen: "Edit client account",
    problem: "Numeric name",
    form: "client-edit",
    field: "client-name",
    value: "123",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-196",
    screen: "Edit client account",
    problem: "Script name",
    form: "client-edit",
    field: "client-name",
    value: "<script>alert(1)</script>",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-197",
    screen: "Edit client account",
    problem: "SQL-like name",
    form: "client-edit",
    field: "client-name",
    value: "' OR 1=1 --",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-198",
    screen: "Edit client account",
    problem: "Emoji name",
    form: "client-edit",
    field: "client-name",
    value: "??",
    error: "Use letters and spaces only. Include at least one letter.",
  },
  {
    id: "NEG-UI-P1-199",
    screen: "Edit client account",
    problem: "Oversized name (constraint bypass)",
    form: "client-edit",
    field: "client-name",
    value: "@name101",
    error: "Enter no more than 100 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-200",
    screen: "Edit client account",
    problem: "Empty email",
    form: "client-edit",
    field: "client-email",
    value: "",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-201",
    screen: "Edit client account",
    problem: "Whitespace email",
    form: "client-edit",
    field: "client-email",
    value: "   ",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-202",
    screen: "Edit client account",
    problem: "Numeric email",
    form: "client-edit",
    field: "client-email",
    value: "123",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-203",
    screen: "Edit client account",
    problem: "Malformed email",
    form: "client-edit",
    field: "client-email",
    value: "bad@",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-204",
    screen: "Edit client account",
    problem: "Local email part exceeds 64 characters",
    form: "client-edit",
    field: "client-email",
    value: "@local65",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-205",
    screen: "Edit client account",
    problem: "Script email",
    form: "client-edit",
    field: "client-email",
    value: "<script>alert(1)</script>",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-206",
    screen: "Edit client account",
    problem: "SQL-like email",
    form: "client-edit",
    field: "client-email",
    value: "' OR 1=1 --",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-207",
    screen: "Edit client account",
    problem: "Emoji email",
    form: "client-edit",
    field: "client-email",
    value: "??@example.com",
    error: "invalid email address",
  },
  {
    id: "NEG-UI-P1-208",
    screen: "Edit client account",
    problem: "Empty contact",
    form: "client-edit",
    field: "client-contact",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-209",
    screen: "Edit client account",
    problem: "Whitespace contact",
    form: "client-edit",
    field: "client-contact",
    value: "   ",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-210",
    screen: "Edit client account",
    problem: "Alphabetic contact",
    form: "client-edit",
    field: "client-contact",
    value: "abcdefghijk",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-211",
    screen: "Edit client account",
    problem: "Ten-digit contact",
    form: "client-edit",
    field: "client-contact",
    value: "0912345678",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-212",
    screen: "Edit client account",
    problem: "Invalid mobile prefix",
    form: "client-edit",
    field: "client-contact",
    value: "07123456789",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-213",
    screen: "Edit client account",
    problem: "Negative contact",
    form: "client-edit",
    field: "client-contact",
    value: "-1",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-214",
    screen: "Edit client account",
    problem: "Zero contact",
    form: "client-edit",
    field: "client-contact",
    value: "0",
    error: "Enter exactly 11 digits",
  },
  {
    id: "NEG-UI-P1-215",
    screen: "Edit client account",
    problem: "Script contact",
    form: "client-edit",
    field: "client-contact",
    value: "<script>alert(1)</script>",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-216",
    screen: "Edit client account",
    problem: "SQL-like contact",
    form: "client-edit",
    field: "client-contact",
    value: "' OR 1=1 --",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-217",
    screen: "Edit client account",
    problem: "Emoji contact",
    form: "client-edit",
    field: "client-contact",
    value: "??",
    error: "Use digits only.",
  },
  {
    id: "NEG-UI-P1-218",
    screen: "Create employee account",
    problem: "Empty name",
    form: "employee-create",
    field: "employee-full-name",
    value: "",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-219",
    screen: "Create employee account",
    problem: "Whitespace name",
    form: "employee-create",
    field: "employee-full-name",
    value: "   ",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-220",
    screen: "Create employee account",
    problem: "One-character name",
    form: "employee-create",
    field: "employee-full-name",
    value: "A",
    error: "Full name must be between 2 and 100 characters.",
  },
  {
    id: "NEG-UI-P1-221",
    screen: "Create employee account",
    problem: "Numeric name",
    form: "employee-create",
    field: "employee-full-name",
    value: "123",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-222",
    screen: "Create employee account",
    problem: "Script name",
    form: "employee-create",
    field: "employee-full-name",
    value: "<script>alert(1)</script>",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-223",
    screen: "Create employee account",
    problem: "SQL-like name",
    form: "employee-create",
    field: "employee-full-name",
    value: "' OR 1=1 --",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-224",
    screen: "Create employee account",
    problem: "Emoji name",
    form: "employee-create",
    field: "employee-full-name",
    value: "??",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-225",
    screen: "Create employee account",
    problem: "Oversized name (constraint bypass)",
    form: "employee-create",
    field: "employee-full-name",
    value: "@name101",
    error: "Full name must be between 2 and 100 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-226",
    screen: "Create employee account",
    problem: "Empty email",
    form: "employee-create",
    field: "employee-email",
    value: "",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-227",
    screen: "Create employee account",
    problem: "Whitespace email",
    form: "employee-create",
    field: "employee-email",
    value: "   ",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-228",
    screen: "Create employee account",
    problem: "Numeric email",
    form: "employee-create",
    field: "employee-email",
    value: "123",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-229",
    screen: "Create employee account",
    problem: "Malformed email",
    form: "employee-create",
    field: "employee-email",
    value: "bad@",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-230",
    screen: "Create employee account",
    problem: "Local email part exceeds 64 characters",
    form: "employee-create",
    field: "employee-email",
    value: "@local65",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-231",
    screen: "Create employee account",
    problem: "Script email",
    form: "employee-create",
    field: "employee-email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-232",
    screen: "Create employee account",
    problem: "SQL-like email",
    form: "employee-create",
    field: "employee-email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-233",
    screen: "Create employee account",
    problem: "Emoji email",
    form: "employee-create",
    field: "employee-email",
    value: "??@example.com",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-234",
    screen: "Create employee account",
    problem: "Empty contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-235",
    screen: "Create employee account",
    problem: "Whitespace contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "   ",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-236",
    screen: "Create employee account",
    problem: "Letters in contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "abcdefghijk",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-237",
    screen: "Create employee account",
    problem: "Ten-digit contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "0912345678",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-238",
    screen: "Create employee account",
    problem: "Invalid mobile prefix",
    form: "employee-create",
    field: "employee-contact-number",
    value: "07123456789",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-239",
    screen: "Create employee account",
    problem: "Negative contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "-1",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-240",
    screen: "Create employee account",
    problem: "Zero contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "0",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-241",
    screen: "Create employee account",
    problem: "Emoji contact",
    form: "employee-create",
    field: "employee-contact-number",
    value: "??",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-242",
    screen: "Create employee account",
    problem: "Empty employee identifier",
    form: "employee-create",
    field: "employee-id",
    value: "",
    error: "Use EXP- followed by letters, numbers, hyphens, or underscores.",
  },
  {
    id: "NEG-UI-P1-243",
    screen: "Create employee account",
    problem: "Oversized identifier (constraint bypass)",
    form: "employee-create",
    field: "employee-id",
    value: "@id41",
    error: "Employee ID must be between 2 and 40 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-244",
    screen: "Create employee account",
    problem: "Empty position",
    form: "employee-create",
    field: "employee-position",
    value: "",
    error: "Position is required.",
  },
  {
    id: "NEG-UI-P1-245",
    screen: "Create employee account",
    problem: "Whitespace position",
    form: "employee-create",
    field: "employee-position",
    value: "   ",
    error: "Position is required.",
  },
  {
    id: "NEG-UI-P1-246",
    screen: "Create employee account",
    problem: "One-character position",
    form: "employee-create",
    field: "employee-position",
    value: "Q",
    error: "Position must be at least 2 characters.",
  },
  {
    id: "NEG-UI-P1-247",
    screen: "Create employee account",
    problem: "Numeric-only position",
    form: "employee-create",
    field: "employee-position",
    value: "123",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-248",
    screen: "Create employee account",
    problem: "Script position",
    form: "employee-create",
    field: "employee-position",
    value: "<script>alert(1)</script>",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-249",
    screen: "Create employee account",
    problem: "Emoji position",
    form: "employee-create",
    field: "employee-position",
    value: "??",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-250",
    screen: "Create employee account",
    problem: "Oversized position (constraint bypass)",
    form: "employee-create",
    field: "employee-position",
    value: "@name101",
    error: "Position must be 100 characters or fewer.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-251",
    screen: "Create employee account",
    problem: "Missing start date",
    form: "employee-create",
    field: "employee-start-date",
    value: "",
    error: "Start date is required.",
  },
  {
    id: "NEG-UI-P1-252",
    screen: "Create employee account",
    problem: "Missing employment type",
    form: "employee-create",
    field: "select:employee-employment-type",
    value: "",
    error: "Select an employment type.",
  },
  {
    id: "NEG-UI-P1-253",
    screen: "Create employee account",
    problem: "Missing department",
    form: "employee-create",
    field: "select:employee-department",
    value: "",
    error: "Select a department.",
  },
  {
    id: "NEG-UI-P1-254",
    screen: "Create employee account",
    problem: "Missing team selection",
    form: "employee-create",
    field: "select:employee-team",
    value: "",
    error: "Select a team or No team.",
  },
  {
    id: "NEG-UI-P1-255",
    screen: "Create employee account",
    problem: "Past start date",
    form: "employee-create",
    field: "employee-start-date",
    value: "2000-01-01",
    error: "Start date must be today or later.",
  },
  {
    id: "NEG-UI-P1-256",
    screen: "Create employee account",
    problem: "Empty initial password",
    form: "employee-create",
    field: "employee-password",
    value: "",
    error: "Password is required.",
  },
  {
    id: "NEG-UI-P1-257",
    screen: "Create employee account",
    problem: "Whitespace initial password",
    form: "employee-create",
    field: "employee-password",
    value: "   ",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-258",
    screen: "Create employee account",
    problem: "Short initial password",
    form: "employee-create",
    field: "employee-password",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-259",
    screen: "Create employee account",
    problem: "Missing initial password uppercase",
    form: "employee-create",
    field: "employee-password",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-260",
    screen: "Create employee account",
    problem: "Missing initial password digit",
    form: "employee-create",
    field: "employee-password",
    value: "PasswordLong!",
    error: "Include at least one number.",
  },
  {
    id: "NEG-UI-P1-261",
    screen: "Create employee account",
    problem: "Oversized initial password (constraint bypass)",
    form: "employee-create",
    field: "employee-password",
    value: "@password1025",
    error: "Password is too long.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-262",
    screen: "Create employee account",
    problem: "Empty initial confirmation",
    form: "employee-create",
    field: "employee-password-confirmation",
    value: "",
    error: "Please confirm the password.",
  },
  {
    id: "NEG-UI-P1-263",
    screen: "Create employee account",
    problem: "Whitespace initial confirmation",
    form: "employee-create",
    field: "employee-password-confirmation",
    value: "   ",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-264",
    screen: "Create employee account",
    problem: "Script initial confirmation",
    form: "employee-create",
    field: "employee-password-confirmation",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-265",
    screen: "Create employee account",
    problem: "Emoji initial confirmation",
    form: "employee-create",
    field: "employee-password-confirmation",
    value: "??",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-266",
    screen: "Edit employee account",
    problem: "Empty name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-267",
    screen: "Edit employee account",
    problem: "Whitespace name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "   ",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-268",
    screen: "Edit employee account",
    problem: "One-character name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "A",
    error: "Full name must be between 2 and 100 characters.",
  },
  {
    id: "NEG-UI-P1-269",
    screen: "Edit employee account",
    problem: "Numeric name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "123",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-270",
    screen: "Edit employee account",
    problem: "Script name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "<script>alert(1)</script>",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-271",
    screen: "Edit employee account",
    problem: "SQL-like name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "' OR 1=1 --",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-272",
    screen: "Edit employee account",
    problem: "Emoji name",
    form: "employee-edit",
    field: "employee-full-name",
    value: "??",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-273",
    screen: "Edit employee account",
    problem: "Oversized name (constraint bypass)",
    form: "employee-edit",
    field: "employee-full-name",
    value: "@name101",
    error: "Full name must be between 2 and 100 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-274",
    screen: "Edit employee account",
    problem: "Empty email",
    form: "employee-edit",
    field: "employee-email",
    value: "",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-275",
    screen: "Edit employee account",
    problem: "Whitespace email",
    form: "employee-edit",
    field: "employee-email",
    value: "   ",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-276",
    screen: "Edit employee account",
    problem: "Numeric email",
    form: "employee-edit",
    field: "employee-email",
    value: "123",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-277",
    screen: "Edit employee account",
    problem: "Malformed email",
    form: "employee-edit",
    field: "employee-email",
    value: "bad@",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-278",
    screen: "Edit employee account",
    problem: "Local email part exceeds 64 characters",
    form: "employee-edit",
    field: "employee-email",
    value: "@local65",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-279",
    screen: "Edit employee account",
    problem: "Script email",
    form: "employee-edit",
    field: "employee-email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-280",
    screen: "Edit employee account",
    problem: "SQL-like email",
    form: "employee-edit",
    field: "employee-email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-281",
    screen: "Edit employee account",
    problem: "Emoji email",
    form: "employee-edit",
    field: "employee-email",
    value: "??@example.com",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-282",
    screen: "Edit employee account",
    problem: "Empty contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-283",
    screen: "Edit employee account",
    problem: "Whitespace contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "   ",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-284",
    screen: "Edit employee account",
    problem: "Letters in contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "abcdefghijk",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-285",
    screen: "Edit employee account",
    problem: "Ten-digit contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "0912345678",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-286",
    screen: "Edit employee account",
    problem: "Invalid mobile prefix",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "07123456789",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-287",
    screen: "Edit employee account",
    problem: "Negative contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "-1",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-288",
    screen: "Edit employee account",
    problem: "Zero contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "0",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-289",
    screen: "Edit employee account",
    problem: "Emoji contact",
    form: "employee-edit",
    field: "employee-contact-number",
    value: "??",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-290",
    screen: "Edit employee account",
    problem: "Empty employee identifier",
    form: "employee-edit",
    field: "employee-id",
    value: "",
    error: "Use EXP- followed by letters, numbers, hyphens, or underscores.",
  },
  {
    id: "NEG-UI-P1-291",
    screen: "Edit employee account",
    problem: "Oversized identifier (constraint bypass)",
    form: "employee-edit",
    field: "employee-id",
    value: "@id41",
    error: "Employee ID must be between 2 and 40 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-292",
    screen: "Edit employee account",
    problem: "Empty position",
    form: "employee-edit",
    field: "employee-position",
    value: "",
    error: "Position is required.",
  },
  {
    id: "NEG-UI-P1-293",
    screen: "Edit employee account",
    problem: "Whitespace position",
    form: "employee-edit",
    field: "employee-position",
    value: "   ",
    error: "Position is required.",
  },
  {
    id: "NEG-UI-P1-294",
    screen: "Edit employee account",
    problem: "One-character position",
    form: "employee-edit",
    field: "employee-position",
    value: "Q",
    error: "Position must be at least 2 characters.",
  },
  {
    id: "NEG-UI-P1-295",
    screen: "Edit employee account",
    problem: "Numeric-only position",
    form: "employee-edit",
    field: "employee-position",
    value: "123",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-296",
    screen: "Edit employee account",
    problem: "Script position",
    form: "employee-edit",
    field: "employee-position",
    value: "<script>alert(1)</script>",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-297",
    screen: "Edit employee account",
    problem: "Emoji position",
    form: "employee-edit",
    field: "employee-position",
    value: "??",
    error:
      "Enter a job title using letters, numbers, and standard punctuation.",
  },
  {
    id: "NEG-UI-P1-298",
    screen: "Edit employee account",
    problem: "Oversized position (constraint bypass)",
    form: "employee-edit",
    field: "employee-position",
    value: "@name101",
    error: "Position must be 100 characters or fewer.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-299",
    screen: "Edit employee account",
    problem: "Missing start date",
    form: "employee-edit",
    field: "employee-start-date",
    value: "",
    error: "Start date is required.",
  },
  {
    id: "NEG-UI-P1-300",
    screen: "Edit Admin account",
    problem: "Empty name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-301",
    screen: "Edit Admin account",
    problem: "Whitespace name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "   ",
    error: "Full name is required.",
  },
  {
    id: "NEG-UI-P1-302",
    screen: "Edit Admin account",
    problem: "One-character name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "A",
    error: "Full name must be between 2 and 100 characters.",
  },
  {
    id: "NEG-UI-P1-303",
    screen: "Edit Admin account",
    problem: "Numeric name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "123",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-304",
    screen: "Edit Admin account",
    problem: "Script name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "<script>alert(1)</script>",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-305",
    screen: "Edit Admin account",
    problem: "SQL-like name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "' OR 1=1 --",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-306",
    screen: "Edit Admin account",
    problem: "Emoji name",
    form: "admin-edit",
    field: "employee-full-name",
    value: "??",
    error: "Letters, spaces, hyphens, apostrophes and periods only.",
  },
  {
    id: "NEG-UI-P1-307",
    screen: "Edit Admin account",
    problem: "Oversized name (constraint bypass)",
    form: "admin-edit",
    field: "employee-full-name",
    value: "@name101",
    error: "Full name must be between 2 and 100 characters.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-308",
    screen: "Edit Admin account",
    problem: "Empty email",
    form: "admin-edit",
    field: "employee-email",
    value: "",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-309",
    screen: "Edit Admin account",
    problem: "Whitespace email",
    form: "admin-edit",
    field: "employee-email",
    value: "   ",
    error: "Email is required.",
  },
  {
    id: "NEG-UI-P1-310",
    screen: "Edit Admin account",
    problem: "Numeric email",
    form: "admin-edit",
    field: "employee-email",
    value: "123",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-311",
    screen: "Edit Admin account",
    problem: "Malformed email",
    form: "admin-edit",
    field: "employee-email",
    value: "bad@",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-312",
    screen: "Edit Admin account",
    problem: "Local email part exceeds 64 characters",
    form: "admin-edit",
    field: "employee-email",
    value: "@local65",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-313",
    screen: "Edit Admin account",
    problem: "Script email",
    form: "admin-edit",
    field: "employee-email",
    value: "<script>alert(1)</script>",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-314",
    screen: "Edit Admin account",
    problem: "SQL-like email",
    form: "admin-edit",
    field: "employee-email",
    value: "' OR 1=1 --",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-315",
    screen: "Edit Admin account",
    problem: "Emoji email",
    form: "admin-edit",
    field: "employee-email",
    value: "??@example.com",
    error: "Enter a valid email address.",
  },
  {
    id: "NEG-UI-P1-316",
    screen: "Edit Admin account",
    problem: "Empty contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-317",
    screen: "Edit Admin account",
    problem: "Whitespace contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "   ",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-318",
    screen: "Edit Admin account",
    problem: "Letters in contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "abcdefghijk",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-319",
    screen: "Edit Admin account",
    problem: "Ten-digit contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "0912345678",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-320",
    screen: "Edit Admin account",
    problem: "Invalid mobile prefix",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "07123456789",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-321",
    screen: "Edit Admin account",
    problem: "Negative contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "-1",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-322",
    screen: "Edit Admin account",
    problem: "Zero contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "0",
    error: "Enter 11 digits starting with 09 or 08.",
  },
  {
    id: "NEG-UI-P1-323",
    screen: "Edit Admin account",
    problem: "Emoji contact",
    form: "admin-edit",
    field: "employee-contact-number",
    value: "??",
    error: "Contact number is required.",
  },
  {
    id: "NEG-UI-P1-324",
    screen: "Reset client password",
    problem: "Empty new password",
    form: "client-reset",
    field: "change-newPassword",
    value: "",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-325",
    screen: "Reset client password",
    problem: "Whitespace new password",
    form: "client-reset",
    field: "change-newPassword",
    value: "   ",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-326",
    screen: "Reset client password",
    problem: "Short new password",
    form: "client-reset",
    field: "change-newPassword",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-327",
    screen: "Reset client password",
    problem: "Missing uppercase",
    form: "client-reset",
    field: "change-newPassword",
    value: "lowercase123!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-328",
    screen: "Reset client password",
    problem: "Missing lowercase",
    form: "client-reset",
    field: "change-newPassword",
    value: "UPPERCASE123!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-329",
    screen: "Reset client password",
    problem: "Missing number",
    form: "client-reset",
    field: "change-newPassword",
    value: "PasswordLong!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-330",
    screen: "Reset client password",
    problem: "Missing special character",
    form: "client-reset",
    field: "change-newPassword",
    value: "PasswordLong123",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-331",
    screen: "Reset client password",
    problem: "Script-only password",
    form: "client-reset",
    field: "change-newPassword",
    value: "<script>alert(1)</script>",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-332",
    screen: "Reset client password",
    problem: "SQL-like password",
    form: "client-reset",
    field: "change-newPassword",
    value: "' OR 1=1 --",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-333",
    screen: "Reset client password",
    problem: "Emoji-only password",
    form: "client-reset",
    field: "change-newPassword",
    value: "????????????????????????",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-334",
    screen: "Reset client password",
    problem: "Oversized new password (constraint bypass)",
    form: "client-reset",
    field: "change-newPassword",
    value: "@password1025",
    error: "Use no more than 1,024 bytes.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-335",
    screen: "Reset client password",
    problem: "Empty confirmation",
    form: "client-reset",
    field: "change-confirmation",
    value: "",
    error: "Confirm your new password.",
  },
  {
    id: "NEG-UI-P1-336",
    screen: "Reset client password",
    problem: "Whitespace confirmation",
    form: "client-reset",
    field: "change-confirmation",
    value: "   ",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-337",
    screen: "Reset client password",
    problem: "Mismatched confirmation",
    form: "client-reset",
    field: "change-confirmation",
    value: "WrongPassword123!",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-338",
    screen: "Reset client password",
    problem: "Script confirmation",
    form: "client-reset",
    field: "change-confirmation",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-339",
    screen: "Reset client password",
    problem: "Emoji confirmation",
    form: "client-reset",
    field: "change-confirmation",
    value: "??",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-340",
    screen: "Reset Admin password",
    problem: "Empty new password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-341",
    screen: "Reset Admin password",
    problem: "Whitespace new password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "   ",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-342",
    screen: "Reset Admin password",
    problem: "Short new password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "Abcdefgh1!x",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-343",
    screen: "Reset Admin password",
    problem: "Missing uppercase",
    form: "admin-reset",
    field: "change-newPassword",
    value: "lowercase123!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-344",
    screen: "Reset Admin password",
    problem: "Missing lowercase",
    form: "admin-reset",
    field: "change-newPassword",
    value: "UPPERCASE123!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-345",
    screen: "Reset Admin password",
    problem: "Missing number",
    form: "admin-reset",
    field: "change-newPassword",
    value: "PasswordLong!",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-346",
    screen: "Reset Admin password",
    problem: "Missing special character",
    form: "admin-reset",
    field: "change-newPassword",
    value: "PasswordLong123",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-347",
    screen: "Reset Admin password",
    problem: "Script-only password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "<script>alert(1)</script>",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-348",
    screen: "Reset Admin password",
    problem: "SQL-like password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "' OR 1=1 --",
    error: "Use at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-349",
    screen: "Reset Admin password",
    problem: "Emoji-only password",
    form: "admin-reset",
    field: "change-newPassword",
    value: "????????????????????????",
    error: "Include uppercase, lowercase, a number and a special character.",
  },
  {
    id: "NEG-UI-P1-350",
    screen: "Reset Admin password",
    problem: "Oversized new password (constraint bypass)",
    form: "admin-reset",
    field: "change-newPassword",
    value: "@password1025",
    error: "Use no more than 1,024 bytes.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-351",
    screen: "Reset Admin password",
    problem: "Empty confirmation",
    form: "admin-reset",
    field: "change-confirmation",
    value: "",
    error: "Confirm your new password.",
  },
  {
    id: "NEG-UI-P1-352",
    screen: "Reset Admin password",
    problem: "Whitespace confirmation",
    form: "admin-reset",
    field: "change-confirmation",
    value: "   ",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-353",
    screen: "Reset Admin password",
    problem: "Mismatched confirmation",
    form: "admin-reset",
    field: "change-confirmation",
    value: "WrongPassword123!",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-354",
    screen: "Reset Admin password",
    problem: "Script confirmation",
    form: "admin-reset",
    field: "change-confirmation",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-355",
    screen: "Reset Admin password",
    problem: "Emoji confirmation",
    form: "admin-reset",
    field: "change-confirmation",
    value: "??",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-356",
    screen: "Create employee login",
    problem: "Empty new password",
    form: "login-create",
    field: "login-password",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-357",
    screen: "Create employee login",
    problem: "Whitespace new password",
    form: "login-create",
    field: "login-password",
    value: "   ",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-358",
    screen: "Create employee login",
    problem: "Short new password",
    form: "login-create",
    field: "login-password",
    value: "Abcdefgh1!x",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-359",
    screen: "Create employee login",
    problem: "Missing uppercase",
    form: "login-create",
    field: "login-password",
    value: "lowercase123!",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-360",
    screen: "Create employee login",
    problem: "Missing lowercase",
    form: "login-create",
    field: "login-password",
    value: "UPPERCASE123!",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-361",
    screen: "Create employee login",
    problem: "Missing number",
    form: "login-create",
    field: "login-password",
    value: "PasswordLong!",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-362",
    screen: "Create employee login",
    problem: "Missing special character",
    form: "login-create",
    field: "login-password",
    value: "PasswordLong123",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-363",
    screen: "Create employee login",
    problem: "Script-only password",
    form: "login-create",
    field: "login-password",
    value: "<script>alert(1)</script>",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-364",
    screen: "Create employee login",
    problem: "SQL-like password",
    form: "login-create",
    field: "login-password",
    value: "' OR 1=1 --",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-365",
    screen: "Create employee login",
    problem: "Emoji-only password",
    form: "login-create",
    field: "login-password",
    value: "????????????????????????",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
  },
  {
    id: "NEG-UI-P1-366",
    screen: "Create employee login",
    problem: "Oversized new password (constraint bypass)",
    form: "login-create",
    field: "login-password",
    value: "@password1025",
    error:
      "Use at least 12 characters with uppercase, lowercase, a number, and a special character.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-367",
    screen: "Create employee login",
    problem: "Empty confirmation",
    form: "login-create",
    field: "login-confirmation",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-368",
    screen: "Create employee login",
    problem: "Whitespace confirmation",
    form: "login-create",
    field: "login-confirmation",
    value: "   ",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-369",
    screen: "Create employee login",
    problem: "Mismatched confirmation",
    form: "login-create",
    field: "login-confirmation",
    value: "WrongPassword123!",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-370",
    screen: "Create employee login",
    problem: "Script confirmation",
    form: "login-create",
    field: "login-confirmation",
    value: "<script>alert(1)</script>",
    error: "Passwords do not match.",
  },
  {
    id: "NEG-UI-P1-371",
    screen: "Create employee login",
    problem: "Emoji confirmation",
    form: "login-create",
    field: "login-confirmation",
    value: "??",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-372",
    screen: "Change own password",
    problem: "Empty new password",
    form: "self-password",
    field: "newPassword",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-373",
    screen: "Change own password",
    problem: "Whitespace new password",
    form: "self-password",
    field: "newPassword",
    value: "   ",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-374",
    screen: "Change own password",
    problem: "Short new password",
    form: "self-password",
    field: "newPassword",
    value: "Abcdefgh1!x",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-375",
    screen: "Change own password",
    problem: "Missing uppercase",
    form: "self-password",
    field: "newPassword",
    value: "lowercase123!",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-376",
    screen: "Change own password",
    problem: "Missing lowercase",
    form: "self-password",
    field: "newPassword",
    value: "UPPERCASE123!",
    error: "Include at least one lowercase letter.",
  },
  {
    id: "NEG-UI-P1-377",
    screen: "Change own password",
    problem: "Missing number",
    form: "self-password",
    field: "newPassword",
    value: "PasswordLong!",
    error: "Include at least one number.",
  },
  {
    id: "NEG-UI-P1-378",
    screen: "Change own password",
    problem: "Missing special character",
    form: "self-password",
    field: "newPassword",
    value: "PasswordLong123",
    error: "Include at least one special character.",
  },
  {
    id: "NEG-UI-P1-379",
    screen: "Change own password",
    problem: "Script-only password",
    form: "self-password",
    field: "newPassword",
    value: "<script>alert(1)</script>",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-380",
    screen: "Change own password",
    problem: "SQL-like password",
    form: "self-password",
    field: "newPassword",
    value: "' OR 1=1 --",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-381",
    screen: "Change own password",
    problem: "Emoji-only password",
    form: "self-password",
    field: "newPassword",
    value: "????????????????????????",
    error: "Include at least one capital letter.",
  },
  {
    id: "NEG-UI-P1-382",
    screen: "Change own password",
    problem: "Oversized new password (constraint bypass)",
    form: "self-password",
    field: "newPassword",
    value: "@password1025",
    error: "Password is too long.",
    inject: true,
  },
  {
    id: "NEG-UI-P1-383",
    screen: "Change own password",
    problem: "Empty confirmation",
    form: "self-password",
    field: "confirmPassword",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-384",
    screen: "Change own password",
    problem: "Whitespace confirmation",
    form: "self-password",
    field: "confirmPassword",
    value: "   ",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-385",
    screen: "Change own password",
    problem: "Mismatched confirmation",
    form: "self-password",
    field: "confirmPassword",
    value: "WrongPassword123!",
    error: "The new passwords do not match.",
  },
  {
    id: "NEG-UI-P1-386",
    screen: "Change own password",
    problem: "Script confirmation",
    form: "self-password",
    field: "confirmPassword",
    value: "<script>alert(1)</script>",
    error: "The new passwords do not match.",
  },
  {
    id: "NEG-UI-P1-387",
    screen: "Change own password",
    problem: "Emoji confirmation",
    form: "self-password",
    field: "confirmPassword",
    value: "??",
    error: "Enter at least 12 characters.",
  },
  {
    id: "NEG-UI-P1-388",
    screen: "Change own password",
    problem: "Empty current password",
    form: "self-password",
    field: "currentPassword",
    value: "",
    error: "Complete this field.",
  },
  {
    id: "NEG-UI-P1-389",
    screen: "Change own password",
    problem: "Whitespace current password (stubbed rejection)",
    form: "self-password",
    field: "currentPassword",
    value: "   ",
    error: "Current password is incorrect.",
    reject: true,
  },
  {
    id: "NEG-UI-P1-390",
    screen: "Change own password",
    problem: "Script-looking current password (stubbed rejection)",
    form: "self-password",
    field: "currentPassword",
    value: "<script>alert(1)</script>",
    error: "Current password is incorrect.",
    reject: true,
  },
  {
    id: "NEG-UI-P1-391",
    screen: "Change own password",
    problem: "SQL-looking current password (stubbed rejection)",
    form: "self-password",
    field: "currentPassword",
    value: "' OR 1=1 --",
    error: "Current password is incorrect.",
    reject: true,
  },
  {
    id: "NEG-UI-P1-392",
    screen: "Change own password",
    problem: "Emoji current password (stubbed rejection)",
    form: "self-password",
    field: "currentPassword",
    value: "??",
    error: "Current password is incorrect.",
    reject: true,
  },
]
// CASES_END

function valueOf(value: string) {
  const values: Record<string, string> = {
    "@name101": "A".repeat(101),
    "@nameCombined101": "A".repeat(96),
    "@email255": "a".repeat(243) + "@example.com",
    "@local65": "a".repeat(65) + "@example.com",
    "@password1025": "Aa1!" + "x".repeat(1021),
    "@passwordUnicode1025": "Aa1!x" + "😀".repeat(255),
    "@phone21": "0".repeat(21),
    "@id41": "A".repeat(37),
  }
  return values[value] ?? value
}

const password = "SyntheticPassword123!"
const timestamp = "2026-01-01T00:00:00.000Z"
const target = accountFor("USER", {
  id: "qa-client",
  fullName: "Taylor Client",
  email: "client@example.com",
  contactNumber: "09123456789",
})
const admin = accountFor("ADMIN", {
  id: "qa-admin-account",
  fullName: "Taylor Admin",
  email: "admin@example.com",
  contactNumber: "09123456789",
})
const employee: Employee = {
  id: "qa-employee",
  employeeId: "EXP-0042",
  fullName: "Taylor Employee",
  email: "employee@example.com",
  contactNumber: "09123456789",
  position: "QA Engineer",
  employmentType: "FULL_TIME",
  status: "ACTIVE",
  startDate: timestamp,
  departmentId: "dept-1",
  teamId: null,
  department: { id: "dept-1", name: "Engineering", code: "ENG", color: "teal" },
  team: null,
  accountId: "qa-staff-account",
  accountRole: "STAFF",
  hasAccount: true,
  hasEmployeeRecord: true,
  accountIsActive: true,
  accountDeletedAt: null,
  createdAt: timestamp,
  updatedAt: timestamp,
}
const adminEmployee: Employee = {
  ...employee,
  id: "qa-admin",
  fullName: admin.fullName!,
  email: admin.email,
  accountId: admin.id,
  accountRole: "ADMIN",
}
const orphanEmployee: Employee = {
  ...employee,
  id: "qa-no-login",
  fullName: "Taylor Offline",
  hasAccount: false,
  accountId: undefined,
  accountIsActive: null,
}

type Attempt = { path: string; method: string; body: unknown }
async function portal(page: Page) {
  await restoreSession(page, "SUPERADMIN", {
    initialUsers: [target, admin],
    initialEmployees: [employee, adminEmployee, orphanEmployee],
  })
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === "GET" && path === "/api/auth/settings")
      return route.fulfill({
        json: {
          preferences: {
            timeZone: "Asia/Manila",
            dateFormat: "MM/DD/YYYY",
            timeFormat: "12h",
            workflowNotifications: true,
          },
          sessions: [
            {
              id: "qa-current",
              current: true,
              device: "Current browser",
              location: null,
              createdAt: timestamp,
              lastActiveAt: null,
            },
            {
              id: "qa-other",
              current: false,
              device: "QA other device",
              location: null,
              createdAt: timestamp,
              lastActiveAt: null,
            },
          ],
        },
      })
    if (request.method() === "GET" && path === `/api/users/${admin.id}`)
      return route.fulfill({ json: { user: admin } })
    if (request.method() === "GET" && path === `/api/users/${admin.id}/access`)
      return route.fulfill({
        json: {
          access: ["employees:read"],
          pages: [
            {
              id: "employees",
              group: "People",
              label: "Employees",
              actions: ["read", "create", "edit", "delete"],
            },
          ],
          presets: [],
          employeeId: adminEmployee.id,
        },
      })
    if (request.method() === "GET" && path.endsWith("/status-options"))
      return route.fulfill({
        json: {
          isDepartmentHead: false,
          replacementCandidates: [],
          recommendedReplacementEmployeeId: null,
          willRestoreOriginalHead: false,
        },
      })
    return route.fallback()
  })
}

/** Last-registered handler captures every mutation before existing fixture handlers. */
async function guardWrites(page: Page, expectedError?: string) {
  const attempts: Attempt[] = []
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    if (["GET", "HEAD", "OPTIONS"].includes(request.method()))
      return route.fallback()
    let body: unknown = request.postData()
    try {
      body = request.postDataJSON() as unknown
    } catch {
      /* A body is optional. */
    }
    attempts.push({
      path: new URL(request.url()).pathname,
      method: request.method(),
      body,
    })
    const path = new URL(request.url()).pathname
    const status =
      expectedError && path === "/api/auth/login"
        ? 401
        : path === "/api/auth/register"
          ? 400
          : expectedError
            ? 403
            : 400
    return route.fulfill({
      status,
      json: {
        error:
          expectedError ?? "QA guard: unexpected submission reached the API.",
      },
    })
  })
  return attempts
}

async function rowAction(page: Page, name: string, action: string) {
  await page
    .getByRole("button", { name: `More actions for ${name}`, exact: true })
    .click()
  await page.getByRole("menuitem", { name: action, exact: true }).click()
}

async function fillRegistration(page: Page) {
  for (const [id, value] of Object.entries({
    "first-name": "Taylor",
    "last-name": "Tester",
    "contact-number": "09123456789",
    email: "taylor@example.com",
    password,
    "confirm-password": password,
  }))
    await page.locator(`#${id}`).fill(value)
}

async function selectOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

async function openForm(page: Page, scenario: Scenario): Promise<Locator> {
  const form = scenario.form
  if (["login", "register", "recovery", "reset", "code"].includes(form)) {
    await page.goto(
      scenario.path ??
        (
          {
            login: "/login",
            register: "/register",
            recovery: "/forgot-password",
            reset: "/reset-password#token=" + "a".repeat(43),
            code: "/register",
          } as Record<string, string>
        )[form],
    )
    if (form === "login") {
      await page.locator("#email").fill("taylor@example.com")
      await page.locator("#password").fill(password)
    } else if (form === "register" || form === "code") {
      await fillRegistration(page)
      if (form === "code") {
        await page.route("**/api/auth/register", (route) =>
          route.fulfill({ status: 202, json: { challengeId: "qa-challenge" } }),
        )
        await page
          .getByRole("button", { name: "Create Account", exact: true })
          .click()
        await expect(
          page.getByRole("heading", { name: "Verify your email" }),
        ).toBeVisible()
        await page.unroute("**/api/auth/register")
      }
    } else if (form === "recovery") {
      await page.locator("#recovery-email").fill("taylor@example.com")
    } else {
      // Invalid-link cases intentionally have no form or password fields.
      if (scenario.field === "token") return page.locator("main")
      await page.locator("#reset-password").fill(password)
      await page.locator("#confirm-reset-password").fill(password)
    }
    return page.locator("form")
  }
  await portal(page)
  if (form === "self-password") {
    await page.goto("/settings")
    await page
      .getByRole("button", { name: "Change password", exact: true })
      .click()
    const dialog = page.getByRole("dialog", {
      name: "Change password",
      exact: true,
    })
    await dialog.locator('[name="currentPassword"]').fill(password)
    await dialog.locator('[name="newPassword"]').fill(password)
    await dialog.locator('[name="confirmPassword"]').fill(password)
    return dialog
  }
  const client = form.startsWith("client")
  await page.goto(client ? "/accounts/clients" : "/accounts/employees")
  if (form === "client-create")
    await page
      .getByRole("button", { name: "Create Client", exact: true })
      .click()
  else if (form === "employee-create")
    await page
      .getByRole("button", { name: "Create Employee", exact: true })
      .click()
  else
    await rowAction(
      page,
      client
        ? target.fullName!
        : form.startsWith("admin")
          ? admin.fullName!
          : form === "login-create"
            ? orphanEmployee.fullName
            : employee.fullName,
      form === "login-create"
        ? "Create login account"
        : client
          ? "Edit client"
          : "Edit",
    )
  let dialog = page.getByRole("dialog").last()
  if (form === "client-reset" || form === "admin-reset") {
    await dialog
      .getByRole("button", { name: "Change password", exact: true })
      .click()
    dialog = page.getByRole("dialog").last()
    await dialog.locator("#change-newPassword").fill(password)
    await dialog.locator("#change-confirmation").fill(password)
  } else if (form === "client-create" || form === "client-edit") {
    await dialog.locator("#client-name").fill("Taylor Client")
    await dialog.locator("#client-email").fill("client@example.com")
    await dialog.locator("#client-contact").fill("09123456789")
    if (form === "client-create")
      await dialog.locator("#client-password").fill(password)
  } else if (form === "employee-create") {
    for (const [id, value] of Object.entries({
      "employee-id": "0043",
      "employee-full-name": "Taylor Employee",
      "employee-email": "employee@example.com",
      "employee-contact-number": "09123456789",
      "employee-position": "QA Engineer",
      "employee-start-date": "2030-01-15",
      "employee-password": password,
      "employee-password-confirmation": password,
    }))
      await dialog.locator(`#${id}`).fill(value)
    // Leave the field under test unselected; every other field remains valid.
    const field = scenario.field.replace("select:", "")
    if (field !== "employee-employment-type")
      await selectOption(page, "Employment type", "Full Time")
    if (field !== "employee-department") {
      await selectOption(page, "Department", "Engineering")
      if (field !== "employee-team") await selectOption(page, "Team", "No Team")
    }
  } else if (form === "login-create") {
    await dialog.locator("#login-password").fill(password)
    await dialog.locator("#login-confirmation").fill(password)
  }
  return dialog
}

async function enterValue(control: Locator, value: string, inject = false) {
  if (!inject) return control.fill(value)
  await control.evaluate((element, text) => {
    if (!(element instanceof HTMLInputElement))
      throw new Error("Expected input control")
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set
    if (!setter) throw new Error("Native input value setter unavailable")
    setter.call(element, text)
    element.dispatchEvent(new Event("input", { bubbles: true }))
  }, value)
  await expect(control).toHaveValue(value)
}

for (const scenario of cases) {
  test(`[${scenario.id}] ${scenario.screen} - ${scenario.problem}`, async ({
    page,
  }) => {
    const scope = await openForm(page, scenario)
    const attempts = await guardWrites(
      page,
      scenario.reject ? scenario.error : undefined,
    )
    if (scenario.field === "token") {
      await expect(
        scope.getByText(scenario.error, { exact: true }),
      ).toBeVisible()
      await expect(page.locator("form")).toHaveCount(0)
      expect(attempts).toEqual([])
      return
    }
    if (!scenario.field.startsWith("select:")) {
      const control =
        scenario.form === "self-password"
          ? scope.locator(`[name="${scenario.field}"]`)
          : scope.locator(`#${scenario.field}`)
      if (scenario.form === "code") {
        // The one-time-code input intentionally overlays visible digit slots.
        await control.focus()
        await page.keyboard.insertText(valueOf(scenario.value))
      } else await enterValue(control, valueOf(scenario.value), scenario.inject)
      if (scenario.form === "self-password" && scenario.field === "newPassword")
        await enterValue(
          scope.locator('[name="confirmPassword"]'),
          valueOf(scenario.value),
          scenario.inject,
        )
    }
    const submit =
      scenario.form === "self-password"
        ? scope.getByRole("button", { name: "Update password", exact: true })
        : scope.locator('button[type="submit"]').last()
    await expect(submit).toBeEnabled()
    await submit.click()
    if (scenario.reject && scenario.form === "login")
      await page.locator('[data-toast="error"]').hover()
    const errorScope =
      scenario.reject && scenario.form === "login" ? page : scope
    const error = errorScope
      .locator(
        '[data-field-error], [role="alert"], [id$="-error"], [data-toast="error"]',
      )
      .filter({ hasText: scenario.error })
      .first()
    await expect(error).toBeVisible()
    await expect(scope).toBeVisible()
    await expect(submit).toBeEnabled()
    if (scenario.reject) {
      expect(attempts).toHaveLength(1)
      expect(attempts[0]?.path).toBe(
        scenario.form === "code"
          ? "/api/auth/register"
          : scenario.form === "self-password"
            ? "/api/auth/change-password"
            : "/api/auth/login",
      )
      if (["login", "code"].includes(scenario.form))
        expect(await storedTokens(page)).toEqual([null, null])
    } else
      expect(attempts, "Invalid input must never be posted to an API").toEqual(
        [],
      )
  })
}

// REJECTIONS_START
const rejections: readonly {
  id: string
  screen: string
  action: string
  error: string
}[] = [
  {
    id: "NEG-UI-P1-393",
    screen: "Access Control",
    action: "Reject stale permission save",
    error: "Account permissions changed. Refresh and try again.",
  },
  {
    id: "NEG-UI-P1-394",
    screen: "Session revocation",
    action: "Reject revocation of another session",
    error: "Session does not belong to this account.",
  },
  {
    id: "NEG-UI-P1-395",
    screen: "Session revocation",
    action: "Reject revocation of other sessions",
    error: "Session revocation is not permitted.",
  },
  {
    id: "NEG-UI-P1-396",
    screen: "Account lifecycle",
    action: "Reject deactivate after permission removal",
    error: "You cannot change this account status.",
  },
  {
    id: "NEG-UI-P1-397",
    screen: "Account lifecycle",
    action: "Reject reactivate after permission removal",
    error: "You cannot change this account status.",
  },
  {
    id: "NEG-UI-P1-398",
    screen: "Account lifecycle",
    action: "Reject archive with linked records",
    error: "The account has related records and cannot be archived.",
  },
  {
    id: "NEG-UI-P1-399",
    screen: "Account lifecycle",
    action: "Reject restore of changed account",
    error: "Account changed. Refresh and try again.",
  },
  {
    id: "NEG-UI-P1-400",
    screen: "Account lifecycle",
    action: "Reject permanent deletion with history",
    error:
      "The account has related historical records and must remain in Archive.",
  },
]
// REJECTIONS_END

for (const scenario of rejections) {
  test(`[${scenario.id}] ${scenario.screen} - ${scenario.action}`, async ({
    page,
  }) => {
    await portal(page)
    const attempts = await guardWrites(page, scenario.error)
    if (scenario.screen === "Access Control") {
      await page.goto("/accounts/employees")
      await rowAction(page, admin.fullName!, "Access Control")
      const dialog = page.getByRole("dialog", {
        name: "Access Control",
        exact: true,
      })
      await dialog
        .getByRole("switch", { name: "Edit Employees", exact: true })
        .check()
      await dialog
        .getByRole("button", { name: "Save access", exact: true })
        .click()
      await expect(
        dialog.getByText(scenario.error, { exact: true }),
      ).toBeVisible()
      await expect(
        dialog.getByRole("switch", { name: "Edit Employees", exact: true }),
      ).toBeChecked()
      expect(attempts).toHaveLength(1)
      expect(attempts[0]?.path).toBe(`/api/users/${admin.id}/access`)
      return
    }
    const session = scenario.screen === "Session revocation"
    await page.goto(session ? "/settings" : "/accounts/clients")
    if (session) {
      if (scenario.action === "Reject revocation of other sessions")
        await page
          .getByRole("button", {
            name: "Sign out all other sessions",
            exact: true,
          })
          .click()
      else
        await page
          .getByRole("button", { name: "Sign out", exact: true })
          .click()
    } else {
      const archived = /restore|permanent/i.test(scenario.action)
      const inactive = archived || /archive|reactivate/i.test(scenario.action)
      await page.route("**/api/clients?**", (route) =>
        route.fulfill({
          json: {
            clients: [
              {
                ...target,
                isActive: !inactive,
                accountDeletedAt: archived ? timestamp : null,
              },
            ],
            total: 1,
            page: 1,
            pageSize: 10,
          },
        }),
      )
      await page.reload()
      if (archived)
        await page.getByRole("button", { name: "Archive", exact: true }).click()
      const action = /permanent/i.test(scenario.action)
        ? "Delete permanently"
        : /restore/i.test(scenario.action)
          ? "Restore account"
          : /archive/i.test(scenario.action)
            ? "Archive account"
            : /reactivate/i.test(scenario.action)
              ? "Reactivate account"
              : "Deactivate account"
      await rowAction(page, target.fullName!, action)
    }
    const dialog = page.getByRole("dialog").last()
    await dialog
      .getByRole("button", {
        name: session
          ? "Sign out"
          : /permanent/i.test(scenario.action)
            ? "Delete Permanently"
            : /restore/i.test(scenario.action)
              ? "Restore account"
              : /archive/i.test(scenario.action)
                ? "Move to Archive"
                : /reactivate/i.test(scenario.action)
                  ? "Reactivate account"
                  : "Deactivate account",
        exact: true,
      })
      .click()
    await expect(
      dialog.getByText(scenario.error, { exact: true }),
    ).toBeVisible()
    await expect(dialog).toBeVisible()
    expect(attempts).toHaveLength(1)
    // Failed actions must not remove the account/session from the displayed list.
    await expect(
      page
        .getByText(session ? "QA other device" : target.email, { exact: true })
        .first(),
    ).toBeVisible()
  })
}

const accessCases = [
  {
    id: "NEG-UI-P1-401",
    screen: "Module entry",
    problem: "Reject module access after permission removal",
    error: "Administrative module access is required",
  },
  {
    id: "NEG-UI-P1-402",
    screen: "Atlas access",
    problem: "Reject assistant access after permission removal",
    error: "Assistant access is not permitted.",
  },
  {
    id: "NEG-UI-P1-403",
    screen: "Sign out",
    problem: "Reject a failed logout without claiming success",
    error: "Couldn't sign out",
  },
  {
    id: "NEG-UI-P1-404",
    screen: "Log out all devices",
    problem: "Reject all-device revocation after password change",
    error: "Device logout is not permitted.",
  },
] as const

for (const scenario of accessCases) {
  test(`[${scenario.id}] ${scenario.screen} - ${scenario.problem}`, async ({
    page,
  }) => {
    await portal(page)
    const attempts = await guardWrites(page, scenario.error)
    if (scenario.screen === "Module entry") {
      await page.route("**/api/modules/service-operations", (route) =>
        route.fulfill({ status: 403, json: { error: scenario.error } }),
      )
      await page.goto("/module/service-operations")
      await expect(
        page.getByRole("alert").filter({ hasText: scenario.error }),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Retry", exact: true }),
      ).toBeVisible()
      expect(attempts).toEqual([])
    } else if (scenario.screen === "Atlas access") {
      await page.route("**/api/assistant/status", (route) =>
        route.fulfill({ status: 403, json: { error: scenario.error } }),
      )
      await page.goto("/settings")
      await page
        .getByRole("button", { name: "Open Atlas", exact: true })
        .click()
      const dialog = page.getByRole("dialog", { name: "Atlas", exact: true })
      await expect(
        dialog.getByRole("alert").filter({ hasText: scenario.error }),
      ).toHaveText(scenario.error)
      await expect(
        dialog.getByRole("button", { name: "Send", exact: true }),
      ).toBeDisabled()
      expect(attempts).toEqual([])
    } else if (scenario.screen === "Sign out") {
      await page.goto("/settings")
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
      await expect(
        page
          .locator('[data-toast="error"]')
          .getByText(scenario.error, { exact: true }),
      ).toBeVisible()
      await expect(page).toHaveURL(/\/settings$/)
      expect(attempts.map(({ path }) => path)).toEqual(["/api/auth/logout"])
      expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
    } else {
      await page.goto("/settings")
      // A successful password update is setup only; it is fulfilled locally.
      await page.route("**/api/auth/change-password", (route) =>
        route.fulfill({ status: 204 }),
      )
      await page
        .getByRole("button", { name: "Change password", exact: true })
        .click()
      const passwordDialog = page.getByRole("dialog", {
        name: "Change password",
        exact: true,
      })
      for (const field of ["currentPassword", "newPassword", "confirmPassword"])
        await passwordDialog.locator(`[name="${field}"]`).fill(password)
      await passwordDialog
        .getByRole("button", { name: "Update password", exact: true })
        .click()
      await page
        .getByRole("dialog", { name: "Password changed", exact: true })
        .getByRole("button", { name: "Yes", exact: true })
        .click()
      const dialog = page.getByRole("dialog", {
        name: "Log out of all devices?",
        exact: true,
      })
      await dialog
        .getByRole("button", { name: "Log out all devices", exact: true })
        .click()
      await expect(dialog.getByRole("alert")).toHaveText(scenario.error)
      await expect(dialog).toBeVisible()
      expect(attempts.map(({ path }) => path)).toEqual([
        "/api/auth/sessions/revoke-all",
      ])
      expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
    }
  })
}
