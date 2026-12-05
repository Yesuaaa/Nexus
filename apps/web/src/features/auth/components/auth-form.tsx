import { Form } from "@/components/ui/form"
import { ArrowUpRight } from "lucide-react"
import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { sileo } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import {
  ApiError,
  PortalAccessError,
  register,
  signInToPortal,
} from "../api/auth-api"
import type { AuthCopy } from "../content/auth-copy"
import { requestErrorMessage } from "../api/auth-errors"
import { PasswordField, TextField } from "./auth-fields"
import { focusOutline } from "../styles/auth-styles"
import {
  fieldIds,
  validateAuth,
  visibleFieldAfterInteraction,
  type Field,
} from "../model/schema"
import type { AuthMode, AuthPortal } from "../model/types"
import type { Role } from "../model/roles"
import { withInquiryService } from "@/features/public-services/model/service-inquiry-link"

export function AuthContent({
  mode,
  portal,
  copy,
  inquiryService,
  onLoggedIn,
}: {
  mode: AuthMode
  portal: AuthPortal
  copy: AuthCopy
  inquiryService?: string
  onLoggedIn: (mode: AuthMode, role: Role) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const submissionInFlight = useRef(false)
  const [fullName, setFullName] = useState("")
  const [contactNumber, setContactNumber] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [visibleErrorField, setVisibleErrorField] = useState<Field | null>(null)
  const [pending, setPending] = useState(false)

  const errors = validateAuth(
    mode,
    { fullName, contactNumber, email, password, confirmPassword },
    copy,
  )
  const visibleError = (field: Field) =>
    visibleErrorField === field ? errors[field] : undefined

  function markTouched(field: Field) {
    setVisibleErrorField((current) =>
      visibleFieldAfterInteraction(current, {
        type: "blur",
        field,
        invalid: Boolean(errors[field]),
      }),
    )
  }

  function handleFieldFocus(field: Field) {
    setVisibleErrorField((current) =>
      visibleFieldAfterInteraction(current, { type: "focus", field }),
    )
  }

  function changeValue(setValue: (value: string) => void, value: string) {
    setValue(value)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submissionInFlight.current) return
    const firstInvalid = (Object.keys(fieldIds) as Field[]).find(
      (field) => errors[field],
    )
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLInputElement>(`#${fieldIds[firstInvalid]}`)
        ?.focus()
      setVisibleErrorField(firstInvalid)
      return
    }
    submissionInFlight.current = true
    setPending(true)
    try {
      if (mode === "login") {
        const account = await signInToPortal(email.trim(), password, portal)
        onLoggedIn("login", account.role)
      } else {
        const account = await register({
          fullName: fullName.trim(),
          contactNumber: contactNumber.trim(),
          email: email.trim(),
          password,
        })
        onLoggedIn("register", account.role)
      }
    } catch (caught) {
      if (caught instanceof PortalAccessError) {
        sileo.error({
          title: copy.signInFailed,
          description:
            portal === "workforce"
              ? copy.workforceAccountRequired
              : copy.clientAccountRequired,
        })
        return
      }
      const message = requestErrorMessage(caught, mode, copy)
      // Submission failures belong in a toast; field validation stays beside
      // the relevant input so users can correct it in place.
      sileo.error({
        title:
          mode === "login"
            ? caught instanceof ApiError && caught.status === 401
              ? copy.signInFailed
              : copy.signInUnavailable
            : copy.accountUnavailable,
        description: message,
      })
    } finally {
      submissionInFlight.current = false
      setPending(false)
    }
  }

  return (
    <div
      className={
        portal === "workforce"
          ? "w-full max-w-[464px]"
          : "flex flex-1 justify-center px-6 sm:px-9"
      }
    >
      <div
        className={
          portal === "workforce"
            ? "auth-form-enter w-full rounded-[24px] border border-border bg-card px-6 py-9 sm:px-9"
            : "auth-form-enter my-auto w-full max-w-[440px] min-w-0 py-8"
        }
      >
        <div className="max-w-[540px] text-center">
          {portal === "client" && (
            <p className="mb-4 text-[11px] font-bold tracking-[0.14em] text-[#203f8c] uppercase">
              Client Portal
            </p>
          )}
          {portal === "workforce" && (
            <p className="mb-4 text-[11px] font-bold tracking-[0.14em] text-[#203f8c] uppercase">
              {copy.workforceLoginEyebrow}
            </p>
          )}
          <h2
            className={
              portal === "workforce"
                ? "text-[clamp(32px,3vw,42px)] leading-[0.98] font-extrabold tracking-[-0.055em] uppercase text-[#10131a]"
                : "text-[clamp(32px,3.4vw,44px)] leading-[0.98] font-extrabold tracking-[-0.055em] uppercase text-[#10131a]"
            }
          >
            {portal === "client" && copy.loginTitle === "Welcome Back" ? (
              mode === "register" ? (
                <>
                  Start a project.
                  <br />
                  <span className="text-[#203f8c]">Create account.</span>
                </>
              ) : (
                <>
                  Welcome back.
                  <br />
                  <span className="text-[#203f8c]">Sign in to portal.</span>
                </>
              )
            ) : portal === "workforce" && copy.loginTitle === "Welcome Back" ? (
              <>
                Staff portal.
                <br />
                <span className="text-[#203f8c]">Team sign in.</span>
              </>
            ) : mode === "register" ? (
              copy.registerTitle
            ) : portal === "workforce" ? (
              copy.workforceLoginTitle
            ) : (
              copy.loginTitle
            )}
          </h2>
          <p
            className={
              portal === "workforce"
                ? "mt-4 text-sm leading-[1.55] text-[#56637a]"
                : "mt-4 text-sm leading-[1.55] text-[#56637a]"
            }
          >
            {portal === "client" && copy.loginTitle === "Welcome Back"
              ? mode === "register"
                ? "Create your Converyn account to continue your inquiry, review quotes, and collaborate inside chat."
                : "Sign in to manage your service requests, active projects, and live team threads."
              : mode === "register"
                ? copy.registerSubtitle
                : portal === "workforce"
                  ? copy.loginTitle === "Welcome Back"
                    ? "Enter your Converyn workforce credentials to manage inquiries, build quotations, and oversee active client threads."
                    : copy.workforceLoginSubtitle
                  : copy.loginSubtitle}
          </p>
        </div>

        <Form
          ref={formRef}
          className={`grid gap-2 ${portal === "workforce" ? "mt-9" : mode === "register" ? "mt-7 max-w-[500px]" : "mt-9 max-w-[500px]"}`}
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {mode === "register" && (
            <div className="grid grid-cols-2 items-start gap-3 max-[420px]:grid-cols-1">
              <TextField
                id="full-name"
                label={copy.fullName}
                type="text"
                value={fullName}
                onChange={(value) => changeValue(setFullName, value)}
                onBlur={() => markTouched("fullName")}
                onFocus={() => handleFieldFocus("fullName")}
                autoComplete="name"
                minLength={2}
                maxLength={100}
                placeholder={copy.fullNamePlaceholder}
                error={visibleError("fullName")}
              />
              <TextField
                id="contact-number"
                label={copy.contactNumber}
                type="tel"
                value={contactNumber}
                onChange={(value) =>
                  changeValue(
                    setContactNumber,
                    value.replace(/\D/g, "").slice(0, 11),
                  )
                }
                onBlur={() => markTouched("contactNumber")}
                onFocus={() => handleFieldFocus("contactNumber")}
                autoComplete="tel"
                placeholder="09123456789"
                error={visibleError("contactNumber")}
              />
            </div>
          )}
          <TextField
            id="email"
            label={copy.emailAddress}
            type="email"
            value={email}
            onChange={(value) => changeValue(setEmail, value)}
            onBlur={() => markTouched("email")}
            onFocus={() => handleFieldFocus("email")}
            autoComplete="email"
            placeholder={
              portal === "workforce" ? "staff@converyn.com" : "user@email.com"
            }
            maxLength={254}
            error={visibleError("email")}
          />
          {mode === "login" ? (
            <PasswordField
              id="password"
              label={copy.password}
              value={password}
              onChange={(value) => changeValue(setPassword, value)}
              onBlur={() => markTouched("password")}
              onFocus={() => handleFieldFocus("password")}
              autoComplete="current-password"
              error={visibleError("password")}
              recoveryHref={
                portal === "workforce"
                  ? "/forgot-password?portal=workforce"
                  : "/forgot-password"
              }
              copy={copy}
            />
          ) : (
            <div className="grid grid-cols-2 items-start gap-3 max-[420px]:grid-cols-1 [&_label]:whitespace-nowrap">
              <PasswordField
                id="password"
                label={copy.password}
                value={password}
                onChange={(value) => changeValue(setPassword, value)}
                onBlur={() => markTouched("password")}
                onFocus={() => handleFieldFocus("password")}
                autoComplete="new-password"
                minLength={12}
                error={visibleError("password")}
                helperText={
                  mode === "register" && !visibleError("password")
                    ? copy.passwordHint
                    : undefined
                }
                copy={copy}
              />
              <PasswordField
                id="confirm-password"
                label={copy.confirmPassword}
                value={confirmPassword}
                onChange={(value) => changeValue(setConfirmPassword, value)}
                onBlur={() => markTouched("confirmPassword")}
                onFocus={() => handleFieldFocus("confirmPassword")}
                autoComplete="new-password"
                minLength={12}
                error={visibleError("confirmPassword")}
                copy={copy}
              />
            </div>
          )}
          <Button
            variant={portal === "workforce" ? "brand" : "default"}
            className={`group flex h-[44px] w-full items-center justify-center gap-2 rounded-md border-0 bg-[#253f8c] text-sm font-bold text-white transition-[background,transform] duration-150 hover:enabled:-translate-y-px hover:bg-[#1a3276] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none ${portal === "workforce" ? "mt-2" : ""} ${focusOutline} ${mode === "register" ? "mt-2" : ""}`}
            type="submit"
            disabled={pending}
          >
            {pending
              ? mode === "login"
                ? copy.signingIn
                : copy.creatingAccount
              : mode === "login"
                ? copy.signInButton
                : copy.createAccountButton}
            <ArrowUpRight
              aria-hidden="true"
              size={15}
              className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
            />
          </Button>
        </Form>

        {portal === "workforce" && mode === "login" && (
          <p className="mt-6 text-center text-xs text-[#66738a]">
            {copy.loginTitle === "Welcome Back"
              ? "Need workforce access? Contact your Department Head."
              : "Kailangan ng workforce access? Makipag-ugnayan sa inyong Department Head."}
          </p>
        )}

        {portal === "client" && (
          <div className="mt-6 space-y-2 text-center text-sm leading-[1.4] text-[#52688d]">
            <p>
              {mode === "login" ? copy.noAccountYet : copy.haveAccountYet}{" "}
              <Link
                href={withInquiryService(
                  mode === "login" ? "/register" : "/login",
                  inquiryService,
                )}
                className={`font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
              >
                {mode === "login" ? copy.createOne : copy.signInHere}
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
