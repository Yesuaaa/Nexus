import { Form } from "@/components/ui/form"
import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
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
import { RegistrationCodeInput } from "./registration-code-input"
import { fieldClass, focusOutline } from "../styles/auth-styles"
import {
  fieldIds,
  registrationCodeLength,
  validateAuth,
  visibleFieldAfterInteraction,
  type Field,
} from "../model/schema"
import type {
  Account,
  AuthMode,
  AuthPortal,
  RegistrationData,
} from "../model/types"
import type { Role } from "../model/roles"
import { withInquiryService } from "@/features/public-services/model/service-inquiry-link"

const formTitleClass =
  "text-3xl leading-tight font-bold tracking-tight text-[#101c3a]"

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
  onLoggedIn: (role: Role) => void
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
      if (verificationCode.length !== registrationCodeLength) {
        setCodeError(copy.verificationCodeRequired)
        event.currentTarget
          .querySelector<HTMLInputElement>("#verification-code")
          ?.focus()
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
    const toastId = sileo.loading({
      title:
        mode === "login"
          ? copy.signingIn
          : challenge && !resend
            ? copy.creatingAccount
            : copy.sendingVerificationCode,
      dismissLabel: copy.dismissToast,
    })
    try {
      let account: Account
      if (mode === "login") {
        account = await signInToPortal(email.trim(), password, portal)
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
          sileo.resolve(toastId, "success", {
            title: copy.verificationCodeSent,
          })
          return
        }
        account = result
      }
      sileo.resolve(toastId, "success", {
        title:
          mode === "register" ? copy.accountCreated : copy.welcomeBackToast,
        description:
          mode === "register" ? copy.welcomeToExp : copy.signedInToast,
      })
      onLoggedIn(account.role)
    } catch (caught) {
      if (challenge && caught instanceof ApiError) {
        if (!resend && caught.status === 400) {
          setCodeError(copy.verificationCodeInvalid)
          sileo.resolve(toastId, "error", { title: copy.accountUnavailable })
          return
        }
        if (caught.status === 429) {
          setCodeError(copy.emailActionRateLimited)
          sileo.resolve(toastId, "error", { title: copy.accountUnavailable })
          return
        }
      }
      if (caught instanceof PortalAccessError) {
        sileo.resolve(toastId, "error", {
          title: copy.signInFailed,
          description:
            portal === "workforce"
              ? copy.workforceAccountRequired
              : copy.clientAccountRequired,
        })
        return
      }
      if (
        mode === "login" &&
        caught instanceof ApiError &&
        caught.status === 403 &&
        caught.code === "ACCOUNT_DEACTIVATED"
      ) {
        sileo.resolve(toastId, "error", {
          title: copy.accountDeactivated,
          description:
            portal === "workforce"
              ? copy.workforceReactivationHelp
              : copy.clientReactivationHelp,
        })
        return
      }
      const message = requestErrorMessage(caught, mode, copy)
      // Submission failures belong in a toast; field validation stays beside
      // the relevant input so users can correct it in place.
      sileo.resolve(toastId, "error", {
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
        <div className="auth-form-enter my-auto w-full max-w-[360px] py-6">
          <h1 className={formTitleClass}>{copy.verifyEmail}</h1>
          <p
            className="mt-2 text-sm leading-relaxed text-[#56637a]"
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
            <div className={cn(fieldClass, "gap-1")}>
              <Label
                htmlFor="verification-code"
                className="text-xs font-semibold"
              >
                {copy.verificationCode}
              </Label>
              <RegistrationCodeInput
                key={challenge.id}
                id="verification-code"
                value={verificationCode}
                onValueChange={(value) => {
                  setVerificationCode(value)
                  setCodeError("")
                }}
                invalid={Boolean(codeError)}
              />
              <FieldError id="verification-code" message={codeError} />
            </div>
            <Button
              variant="brand"
              type="submit"
              className="h-11 rounded-lg font-bold"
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
        workforce ? "w-full" : "flex flex-1 justify-center px-6 sm:px-9"
      }
    >
      <div
        className={
          workforce
            ? "auth-form-enter w-full"
            : "auth-form-enter my-auto w-full max-w-[360px] min-w-0 py-6"
        }
      >
        <h1 className={formTitleClass}>
          {registering
            ? copy.registerTitle
            : workforce
              ? copy.workforceLoginTitle
              : copy.loginTitle}
        </h1>
        {(registering || workforce) && (
          <p className="mt-2 text-sm leading-[1.5] text-[#56637a]">
            {registering ? copy.registerSubtitle : copy.workforceLoginSubtitle}
          </p>
        )}

        <Form
          ref={formRef}
          className={cn(
            "grid [&_[data-slot=form-input]]:bg-white",
            workforce ? "mt-6 gap-4" : "mt-5 gap-3",
          )}
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {mode === "register" && (
            <>
              <div className="grid items-start gap-3 min-[360px]:grid-cols-2">
                <TextField
                  id="first-name"
                  label={copy.firstName}
                  compact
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
                  compact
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
                compact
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
            label={workforce ? copy.workforceEmailLabel : copy.emailAddress}
            compact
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
              compact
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
                compact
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
                compact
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
              "mt-1 h-11 w-full rounded-lg bg-[#253f8c] font-bold hover:bg-[#1a3276] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none",
              workforce &&
                "transition-[background,transform] duration-150 hover:enabled:-translate-y-px",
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
                ? workforce
                  ? copy.workforceSignInButton
                  : copy.signInButton
                : copy.createAccountButton}
          </Button>
        </Form>

        {workforce && mode === "login" && (
          <p className="mt-10 text-xs text-[#56637a]">
            {copy.workforceAccessHelp}
          </p>
        )}

        {portal === "client" && (
          <p className="mt-4 text-center text-sm leading-relaxed text-[#52688d]">
            {registering ? copy.haveAccountYet : copy.noAccountYet}{" "}
            <Link
              href={withInquiryService(
                registering ? "/login" : "/register",
                inquiryService,
              )}
              className={`font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
            >
              {registering ? copy.signInHere : copy.createOne}
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
