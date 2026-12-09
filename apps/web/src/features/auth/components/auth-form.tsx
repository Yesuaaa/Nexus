import { Form } from "@/components/ui/form"
import { ArrowUpRight } from "lucide-react"
import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FormInput } from "@/components/ui/form-input"
import { Label } from "@/components/ui/label"
import {
  ApiError,
  PortalAccessError,
  register,
  signInToPortal,
} from "../api/auth-api"
import type { AuthCopy } from "../content/auth-copy"
import { requestErrorMessage } from "../api/auth-errors"
import { FieldError, PasswordField, TextField } from "./auth-fields"
import { fieldClass, focusOutline, labelClass } from "../styles/auth-styles"
import {
  fieldIds,
  validateAuth,
  visibleFieldAfterInteraction,
  type Field,
} from "../model/schema"
import type { AuthMode, AuthPortal, RegistrationData } from "../model/types"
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
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [contactNumber, setContactNumber] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [visibleErrorField, setVisibleErrorField] = useState<Field | null>(null)
  const [pending, setPending] = useState(false)
  const [challenge, setChallenge] = useState<{
    id: string
    registration: RegistrationData
  } | null>(null)
  const [verificationCode, setVerificationCode] = useState("")
  const [codeError, setCodeError] = useState("")
  const workforce = portal === "workforce"
  const registering = mode === "register"

  const errors = validateAuth(
    mode,
    { firstName, lastName, contactNumber, email, password, confirmPassword },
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (challenge) {
      if (!/^\d{8}$/.test(verificationCode)) {
        setCodeError(copy.verificationCodeRequired)
        return
      }
      void submit()
      return
    }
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
    void submit()
  }

  async function submit(resend = false) {
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setPending(true)
    setCodeError("")
    try {
      if (mode === "login") {
        const account = await signInToPortal(email.trim(), password, portal)
        onLoggedIn("login", account.role)
      } else {
        const registration = challenge?.registration ?? {
          fullName: `${firstName.trim()} ${lastName.trim()}`,
          contactNumber: contactNumber.trim(),
          email: email.trim(),
          password,
        }
        const result = await register({
          ...registration,
          ...(challenge && !resend
            ? { challengeId: challenge.id, verificationCode }
            : {}),
        })
        if ("challengeId" in result) {
          setChallenge({ id: result.challengeId, registration })
          setVerificationCode("")
        } else {
          onLoggedIn("register", result.role)
        }
      }
    } catch (caught) {
      if (challenge && caught instanceof ApiError) {
        if (!resend && caught.status === 400) {
          setCodeError(copy.verificationCodeInvalid)
          return
        }
        if (caught.status === 429) {
          setCodeError(copy.emailActionRateLimited)
          return
        }
      }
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

  if (challenge) {
    return (
      <div className="flex flex-1 justify-center px-6 sm:px-9">
        <div className="auth-form-enter my-auto w-full max-w-[400px] py-8">
          <h1 className="text-[clamp(32px,3vw,44px)] leading-tight font-extrabold tracking-tight text-[#203f8c]">
            {copy.verifyEmail}
          </h1>
          <p
            className="mt-3 text-sm leading-6 text-[#56637a]"
            role="status"
            key={challenge.id}
          >
            {copy.verificationInstructions}{" "}
            <strong className="break-all">
              {challenge.registration.email}
            </strong>
            . {copy.verificationExpiry}
          </p>
          <Form
            className="mt-5 grid gap-3"
            noValidate
            onSubmit={handleSubmit}
            aria-busy={pending}
          >
            <div className={fieldClass}>
              <Label htmlFor="verification-code" className={labelClass}>
                {copy.verificationCode}
              </Label>
              <FormInput
                id="verification-code"
                className="h-12"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                autoFocus
                required
                value={verificationCode}
                onChange={(event) => {
                  setVerificationCode(
                    event.target.value.replace(/\D/g, "").slice(0, 8),
                  )
                  setCodeError("")
                }}
                aria-invalid={Boolean(codeError)}
                aria-describedby="verification-code-error"
              />
              <FieldError id="verification-code" message={codeError} />
            </div>
            <Button
              variant="brand"
              type="submit"
              className="h-11"
              disabled={pending}
            >
              {pending ? copy.emailActionPending : copy.createAccountButton}
            </Button>
            <div className="flex flex-wrap justify-between gap-x-3">
              <Button
                variant="link"
                type="button"
                disabled={pending}
                className="px-0"
                onClick={() => void submit(true)}
              >
                {copy.resendCode}
              </Button>
              <Button
                variant="link"
                type="button"
                disabled={pending}
                className="px-0"
                onClick={() => {
                  setChallenge(null)
                  setVerificationCode("")
                  setCodeError("")
                }}
              >
                {copy.changeEmail}
              </Button>
            </div>
          </Form>
        </div>
      </div>
    )
  }

  return (
    <div
      className={
        workforce
          ? "w-full max-w-[464px]"
          : "flex flex-1 justify-center px-6 sm:px-9"
      }
    >
      <div
        className={
          workforce
            ? "auth-form-enter w-full rounded-[24px] border border-border bg-card px-6 py-9 sm:px-9"
            : "auth-form-enter my-auto w-full max-w-[400px] min-w-0 py-8 min-[850px]:py-3"
        }
      >
        <div>
          <p
            className={cn(
              "text-[11px] font-bold tracking-[0.14em] text-[#203f8c] uppercase",
              workforce ? "mb-4" : "mb-2.5",
            )}
          >
            {workforce ? copy.workforceLoginEyebrow : copy.clientEyebrow}
          </p>
          <h1 className="text-[clamp(32px,3vw,44px)] leading-[1.02] font-extrabold tracking-[-0.055em] text-[#10131a]">
            {registering ? (
              <>
                <span className="block">{copy.registerLead}</span>{" "}
                <span className="block text-[#203f8c]">
                  {copy.registerTitle}
                </span>
              </>
            ) : workforce ? (
              copy.workforceLoginTitle
            ) : (
              copy.loginTitle
            )}
          </h1>
          <p className="mt-3 text-sm leading-[1.5] text-[#56637a]">
            {registering
              ? copy.registerSubtitle
              : workforce
                ? copy.workforceLoginSubtitle
                : copy.loginSubtitle}
          </p>
        </div>

        <Form
          ref={formRef}
          className={cn(
            "grid",
            workforce
              ? "mt-9 gap-3"
              : "mt-5 gap-3.5 min-[850px]:mt-4 min-[850px]:gap-3 [&_[data-slot=form-input]]:bg-white [&_label]:text-xs [&_label]:normal-case",
          )}
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {mode === "register" && (
            <>
              <div className="grid grid-cols-2 items-start gap-3 max-[420px]:grid-cols-1">
                <TextField
                  id="first-name"
                  label={copy.firstName}
                  type="text"
                  value={firstName}
                  onChange={(value) =>
                    changeValue(
                      setFirstName,
                      value.replace(/[^\p{L}\p{M} ]/gu, ""),
                    )
                  }
                  onBlur={() => markTouched("firstName")}
                  onFocus={() => handleFieldFocus("firstName")}
                  autoComplete="given-name"
                  minLength={1}
                  maxLength={100}
                  placeholder={copy.firstNamePlaceholder}
                  error={visibleError("firstName")}
                />
                <TextField
                  id="last-name"
                  label={copy.lastName}
                  type="text"
                  value={lastName}
                  onChange={(value) =>
                    changeValue(
                      setLastName,
                      value.replace(/[^\p{L}\p{M} ]/gu, ""),
                    )
                  }
                  onBlur={() => markTouched("lastName")}
                  onFocus={() => handleFieldFocus("lastName")}
                  autoComplete="family-name"
                  minLength={1}
                  maxLength={100}
                  placeholder={copy.lastNamePlaceholder}
                  error={visibleError("lastName")}
                />
              </div>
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
            </>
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
              mode === "login" ? "name@company.com" : "user@email.com"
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
            <div className="grid grid-cols-2 items-start gap-3 max-[420px]:grid-cols-1">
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
            variant="brand"
            className={cn(
              "mt-1 flex h-11 w-full items-center border-0 bg-[#253f8c] text-sm font-bold text-white hover:bg-[#1a3276] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none",
              "group justify-center rounded-md transition-[background,transform] duration-150 hover:enabled:-translate-y-px",
              focusOutline,
            )}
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
              className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
            />
          </Button>
        </Form>

        {workforce && mode === "login" && (
          <p className="mt-6 text-center text-xs text-[#66738a]">
            {copy.workforceAccessHelp}
          </p>
        )}

        {portal === "client" && (
          <div className="mt-6 border-t border-[#e0e7ef] pt-4 text-sm leading-[1.4] text-[#52688d] min-[850px]:mt-5 min-[850px]:pt-3">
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
