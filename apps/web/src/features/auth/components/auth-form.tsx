import { Form } from "@/components/ui/form"
import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { AuthButtonSpinner } from "./auth-button-spinner"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { cooldownLabel, useEmailCooldown } from "../hooks/use-email-cooldown"
import {
  clearPendingRegistration,
  readPendingRegistration,
  sameEmail,
  writePendingRegistration,
} from "../model/pending-registration"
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
  onLoggedIn: (account: Account) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const submissionInFlight = useRef(false)
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [visibleErrorField, setVisibleErrorField] = useState<Field | null>(null)
  const [pending, setPending] = useState(false)
  const [resending, setResending] = useState(false)
  const [challenge, setChallenge] = useState<{
    id: string
    registration: RegistrationData
  } | null>(null)
  const [verificationCode, setVerificationCode] = useState("")
  const [codeError, setCodeError] = useState("")
  /** The address whose emailed code is still usable after leaving that step. */
  const [codeSentTo, setCodeSentTo] = useState("")
  const { seconds: resendSeconds, start: startCooldown } = useEmailCooldown()
  const [wrongPortal, setWrongPortal] = useState(false)
  const workforce = portal === "workforce"
  const registering = mode === "register"

  useEffect(() => {
    if (!registering) return
    let active = true
    // After hydration: the server cannot see what this tab stored.
    void Promise.resolve().then(() => {
      const saved = readPendingRegistration(sessionStorage)
      if (!active || !saved) return
      setFirstName((current) => current || saved.firstName)
      setLastName((current) => current || saved.lastName)
      setEmail((current) => current || saved.email)
      setCodeSentTo(saved.email)
    })
    return () => {
      active = false
    }
  }, [registering])

  const errors = validateAuth(
    mode,
    { firstName, lastName, email, password, confirmPassword },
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
    if (registering && !termsAccepted) {
      setVisibleErrorField(null)
      setTermsError(true)
      formRef.current
        ?.querySelector<HTMLInputElement>("#registration-terms")
        ?.focus()
      return
    }
    // A code already emailed to this address still works, and the API refuses
    // to send another one for a minute.
    const saved = registering ? readPendingRegistration(sessionStorage) : null
    if (saved && sameEmail(saved.email, email)) {
      setChallenge({ id: saved.challengeId, registration: registrationData() })
      startCooldown(saved.sentAt)
      return
    }
    void submit()
  }

  function registrationData(): RegistrationData {
    const saved = readPendingRegistration(sessionStorage)
    return {
      fullName: `${firstName.trim()} ${lastName.trim()}`,
      ...(saved && sameEmail(saved.email, email) && saved.contactNumber
        ? { contactNumber: saved.contactNumber }
        : {}),
      email: email.trim(),
      password,
    }
  }

  async function submit(resend = false) {
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setResending(resend)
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
    let signedIn = false
    try {
      let account: Account
      if (mode === "login") {
        account = await signInToPortal(email.trim(), password, portal)
      } else {
        const registration = challenge?.registration ?? registrationData()
        const result = await register({
          ...registration,
          ...(challenge && !resend
            ? { challengeId: challenge.id, verificationCode }
            : {}),
        })
        if ("challengeId" in result) {
          writePendingRegistration(sessionStorage, {
            challengeId: result.challengeId,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            ...(registration.contactNumber && {
              contactNumber: registration.contactNumber,
            }),
            email: registration.email,
            sentAt: startCooldown(),
          })
          setCodeSentTo(registration.email)
          setChallenge({ id: result.challengeId, registration })
          setVerificationCode("")
          sileo.resolve(toastId, "success", {
            title: copy.verificationCodeSent,
          })
          return
        }
        clearPendingRegistration(sessionStorage)
        account = result
      }
      sileo.resolve(toastId, "success", {
        title:
          mode === "register" ? copy.accountCreated : copy.welcomeBackToast,
        description:
          mode === "register" ? copy.welcomeToExp : copy.signedInToast,
      })
      onLoggedIn(account)
      signedIn = true
    } catch (caught) {
      if (challenge && caught instanceof ApiError) {
        if (!resend && caught.status === 400) {
          setCodeError(copy.verificationCodeInvalid)
          sileo.resolve(toastId, "error", { title: copy.accountUnavailable })
          return
        }
        if (caught.status === 409) {
          // Already an account, so the code is no longer any use.
          clearPendingRegistration(sessionStorage)
          setCodeSentTo("")
        }
        if (caught.status === 429) {
          if (resend) startCooldown()
          setCodeError(copy.emailActionRateLimited)
          sileo.resolve(toastId, "error", { title: copy.accountUnavailable })
          return
        }
      }
      if (caught instanceof PortalAccessError) {
        setWrongPortal(true)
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
      // Stay busy after success: the next page is still opening, and a second
      // submission would report the new account as already registered.
      if (!signedIn) {
        submissionInFlight.current = false
        setPending(false)
        setResending(false)
      }
    }
  }

  if (challenge) {
    return (
      <div className="flex flex-1 justify-center px-6 sm:px-9">
        <div className="my-auto w-full max-w-[420px] py-6">
          <Link
            href="/"
            aria-label="EXP Digital Solutions home"
            data-auth-home-link
            className={cn("mb-3 block w-fit rounded-sm", focusOutline)}
          >
            <img
              src="/auth/exp-logo.svg"
              alt="EXP"
              className="h-auto w-24"
              width={96}
              height={35}
            />
          </Link>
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
            data-shake-inputs-only
            noValidate
            onSubmit={handleSubmit}
            aria-busy={pending}
          >
            <div className={cn(fieldClass, "relative gap-1")}>
              <Label
                htmlFor="verification-code"
                className="text-xs font-semibold"
              >
                {copy.verificationCode}
              </Label>
              <div className="auth-form-enter">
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
              </div>
              <FieldError id="verification-code" message={codeError} />
            </div>
            <Button
              variant="brand"
              type="submit"
              className="h-11 rounded-lg font-bold"
              disabled={pending}
            >
              {pending && !resending ? (
                <AuthButtonSpinner label={copy.emailActionPending} />
              ) : (
                copy.createAccountButton
              )}
            </Button>
            <div className="flex flex-wrap justify-between gap-x-3">
              <Button
                variant="link"
                type="button"
                disabled={pending || resendSeconds > 0}
                className="px-0"
                onClick={() => void submit(true)}
              >
                {resending ? (
                  <AuthButtonSpinner label={copy.sendingVerificationCode} />
                ) : (
                  cooldownLabel(copy.resendCode, resendSeconds)
                )}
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
          workforce ? "w-full" : "my-auto w-full max-w-[420px] min-w-0 py-6"
        }
      >
        <Link
          href="/"
          aria-label="EXP Digital Solutions home"
          data-auth-home-link
          className={cn("mb-3 block w-fit rounded-sm", focusOutline)}
        >
          <img
            src="/auth/exp-logo.svg"
            alt="EXP"
            className="h-auto w-24"
            width={96}
            height={35}
          />
        </Link>
        <h1 className={formTitleClass}>
          {registering
            ? copy.registerTitle
            : workforce
              ? copy.workforceLoginTitle
              : copy.loginTitle}
        </h1>
        <p className="mt-2 text-sm leading-[1.5] text-[#56637a]">
          {registering
            ? copy.registerSubtitle
            : workforce
              ? copy.workforceLoginSubtitle
              : copy.loginSubtitle}
        </p>
        {registering && codeSentTo && sameEmail(codeSentTo, email) && (
          <p
            className="mt-3 rounded-lg bg-[#eef3fb] px-3 py-2 text-sm leading-relaxed text-[#203f8c]"
            role="status"
          >
            {copy.codeAlreadySent}{" "}
            <strong className="break-all">{codeSentTo}</strong>.{" "}
            {copy.codeAlreadySentHelp}
          </p>
        )}

        <Form
          ref={formRef}
          data-shake-inputs-only
          className={cn(
            "grid [&_[data-slot=form-input]]:bg-background [&_[data-floating-label]]:bg-background",
            workforce ? "mt-6 gap-1" : "mt-5 gap-1",
          )}
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {mode === "register" && (
            <>
              <div className="grid items-start gap-3 min-[360px]:grid-cols-2">
                <TextField
                  floating
                  id="first-name"
                  label={copy.firstName}
                  compact
                  type="text"
                  value={firstName}
                  onChange={(value) => changeValue(setFirstName, value)}
                  onBlur={() => markTouched("firstName")}
                  onFocus={() => handleFieldFocus("firstName")}
                  autoComplete="given-name"
                  minLength={1}
                  maxLength={100}
                  placeholder={copy.firstNamePlaceholder}
                  error={visibleError("firstName")}
                />
                <TextField
                  floating
                  id="last-name"
                  label={copy.lastName}
                  compact
                  type="text"
                  value={lastName}
                  onChange={(value) => changeValue(setLastName, value)}
                  onBlur={() => markTouched("lastName")}
                  onFocus={() => handleFieldFocus("lastName")}
                  autoComplete="family-name"
                  minLength={1}
                  maxLength={100}
                  placeholder={copy.lastNamePlaceholder}
                  error={visibleError("lastName")}
                />
              </div>
            </>
          )}
          <TextField
            floating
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
              floating
              id="password"
              label={copy.password}
              value={password}
              onChange={(value) => changeValue(setPassword, value)}
              onBlur={() => markTouched("password")}
              onFocus={() => handleFieldFocus("password")}
              autoComplete="current-password"
              error={visibleError("password")}
              compact
              copy={copy}
            />
          ) : (
            <div className="grid grid-cols-2 items-start gap-x-3 gap-y-1 max-[420px]:grid-cols-1">
              <PasswordField
                floating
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
                copy={copy}
              />
              <PasswordField
                floating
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
          {mode === "login" && (
            <div className="flex justify-end">
              <Link
                href={
                  portal === "workforce"
                    ? "/forgot-password?portal=workforce"
                    : "/forgot-password"
                }
                className={cn(
                  "text-xs font-medium text-[#1452ad] hover:underline",
                  focusOutline,
                )}
              >
                {copy.forgotPassword}
              </Link>
            </div>
          )}
          {registering && (
            <div className="relative grid gap-2">
              <label
                htmlFor="registration-terms"
                className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-[#56637a]"
              >
                <Checkbox
                  id="registration-terms"
                  name="termsAccepted"
                  required
                  checked={termsAccepted}
                  disabled={pending}
                  className="mt-0.5"
                  aria-invalid={termsError || undefined}
                  aria-describedby={
                    termsError ? "registration-terms-error" : undefined
                  }
                  onChange={(event) => {
                    setTermsAccepted(event.target.checked)
                    if (event.target.checked) setTermsError(false)
                  }}
                />
                <span>
                  {copy.agreeToTerms}{" "}
                  <Link
                    href="/terms-of-use"
                    target="_blank"
                    rel="noopener"
                    className={`font-semibold text-[#253f8c] underline underline-offset-2 ${focusOutline}`}
                  >
                    {copy.terms}
                  </Link>{" "}
                  {copy.acknowledgePrivacy}{" "}
                  <Link
                    href="/privacy-policy"
                    target="_blank"
                    rel="noopener"
                    className={`font-semibold text-[#253f8c] underline underline-offset-2 ${focusOutline}`}
                  >
                    {copy.privacy}
                  </Link>
                  .
                </span>
              </label>
              <FieldError
                id="registration-terms"
                message={termsError ? copy.termsRequired : undefined}
              />
            </div>
          )}
          <Button
            variant="brand"
            className={cn(
              "mt-1 h-11 w-full rounded-lg bg-[#253f8c] font-bold hover:bg-[#1a3276] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none",
              workforce &&
                "transition-[background,transform,scale] duration-150 hover:enabled:-translate-y-px",
              focusOutline,
            )}
            type="submit"
            disabled={pending}
          >
            {pending ? (
              <AuthButtonSpinner
                label={mode === "login" ? copy.signingIn : copy.creatingAccount}
              />
            ) : mode === "login" ? (
              workforce ? (
                copy.workforceSignInButton
              ) : (
                copy.signInButton
              )
            ) : (
              copy.createAccountButton
            )}
          </Button>
        </Form>

        {wrongPortal && workforce && (
          <p className="mt-4 text-center text-sm leading-relaxed text-[#52688d]">
            {copy.clientPortalPrompt}{" "}
            <Link
              href="/login"
              className={`font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
            >
              {copy.clientPortalLink}
            </Link>
          </p>
        )}

        {workforce && mode === "login" && (
          <p className="mt-4 text-xs text-[#56637a]">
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
