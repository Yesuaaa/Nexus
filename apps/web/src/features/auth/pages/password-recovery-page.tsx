"use client"

import {
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { contactPath } from "@/lib/support-contact"
import { isValidEmail } from "@/lib/validation"
import { ApiError, requestPasswordReset, resetPassword } from "../api/auth-api"
import { requestErrorMessage } from "../api/auth-errors"
import { FieldError, PasswordField, TextField } from "../components/auth-fields"
import { AuthButtonSpinner } from "../components/auth-button-spinner"
import { AuthHeader } from "../components/auth-header"
import { AuthLayout } from "../components/auth-layout"
import {
  getAuthCopy,
  getStoredAuthLanguage,
  storeAuthLanguage,
  type AuthCopy,
} from "../content/auth-copy"
import { cooldownLabel, useEmailCooldown } from "../hooks/use-email-cooldown"
import { sameEmail } from "../model/pending-registration"
import { newPasswordIssue } from "../model/schema"
import type { AuthLanguage, AuthPortal } from "../model/types"
import { focusOutline } from "../styles/auth-styles"

const recoveryFormClass = "mt-5 grid gap-3 [&_[data-slot=form-input]]:bg-white"
const recoveryButtonClass = "h-11 w-full rounded-lg font-semibold"

function subscribeLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}

function getServerLanguage(): AuthLanguage {
  return "en"
}

export function PasswordRecoveryPage({
  portal,
  reset = false,
}: {
  portal: AuthPortal
  reset?: boolean
}) {
  const storedLanguage = useSyncExternalStore(
    subscribeLanguage,
    getStoredAuthLanguage,
    getServerLanguage,
  )
  const [selectedLanguage, setLanguage] = useState<AuthLanguage | null>(null)
  const language = selectedLanguage ?? storedLanguage
  const copy = getAuthCopy(language)
  const workforce = portal === "workforce"

  return (
    <AuthLayout
      language={language}
      header={
        <AuthHeader
          copy={copy}
          language={language}
          onLanguageChange={(next) => {
            setLanguage(next)
            storeAuthLanguage(next)
          }}
          variant={workforce ? "workforce-recovery" : "client"}
        />
      }
      footer={
        <footer
          className={`flex shrink-0 items-end px-6 pb-5 text-left text-xs text-[#52688d] sm:px-8 ${workforce ? "min-h-[73px]" : "min-h-14 sm:min-h-16"}`}
        >
          © 2026 EXP Digital Solutions. {copy.rightsReserved}
        </footer>
      }
    >
      <div className="grid w-full max-w-[720px] grid-cols-1 items-center justify-center gap-5 md:grid-cols-[minmax(0,360px)_minmax(0,280px)] md:gap-16 lg:gap-20">
        <div className="auth-form-enter mx-auto w-full max-w-[360px]">
          {reset ? (
            <ResetForm copy={copy} portal={portal} />
          ) : (
            <RequestForm copy={copy} portal={portal} />
          )}
        </div>
        <div className="relative order-first mx-auto aspect-[4/5] w-22 overflow-hidden md:order-none md:w-full">
          <Image
            src="/auth/password-recovery.webp"
            alt=""
            width={966}
            height={994}
            sizes="(width < 768px) 132px, 420px"
            loading="eager"
            data-password-recovery-illustration
            className="absolute top-1/2 left-1/2 h-auto w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2 brightness-[1.1] mix-blend-multiply"
          />
        </div>
      </div>
    </AuthLayout>
  )
}

function RecoveryStep({
  copy,
  portal,
  title,
  description,
  announce = false,
  primarySignIn = false,
  children,
}: {
  copy: AuthCopy
  portal: AuthPortal
  title: string
  description?: string
  announce?: boolean
  primarySignIn?: boolean
  children?: ReactNode
}) {
  const signInHref = portal === "workforce" ? "/internal/login" : "/login"

  return (
    <>
      <h1 className="text-3xl leading-tight font-bold tracking-tight text-[#101c3a]">
        {title}
      </h1>
      {description && (
        <p
          className="mt-2 text-sm leading-relaxed text-[#52688d]"
          role={announce ? "status" : undefined}
        >
          {description}
        </p>
      )}
      {children}
      {primarySignIn ? (
        <Button
          asChild
          variant="brand"
          className={`mt-5 ${recoveryButtonClass}`}
        >
          <Link href={signInHref}>{copy.signInHere}</Link>
        </Button>
      ) : (
        <Link
          href={signInHref}
          className={`mt-6 inline-flex items-center gap-2 rounded-sm text-sm font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          {copy.backToSignIn}
        </Link>
      )}
    </>
  )
}

function recoveryError(error: unknown, copy: AuthCopy) {
  if (error instanceof ApiError && error.status === 429)
    return copy.emailActionRateLimited
  return requestErrorMessage(error, "login", copy)
}

function RequestForm({ copy, portal }: { copy: AuthCopy; portal: AuthPortal }) {
  const [email, setEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [error, setError] = useState("")
  const [sentTo, setSentTo] = useState("")
  const { seconds, start: startCooldown } = useEmailCooldown()
  // The API quietly skips a second email to one address within a minute. A
  // corrected address can be sent straight away.
  const waitSeconds = sameEmail(sentTo, email) ? seconds : 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || waitSeconds > 0) return
    const address = email.trim()
    if (!address) return setError(copy.emailRequired)
    if (!isValidEmail(address)) return setError(copy.emailInvalid)
    setPending(true)
    setError("")
    try {
      await requestPasswordReset(address)
      setSentTo(address)
      startCooldown()
      setSent(true)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404)
        setUnavailable(true)
      else setError(recoveryError(error, copy))
    } finally {
      setPending(false)
    }
  }

  if (sent)
    return (
      <RecoveryStep
        copy={copy}
        portal={portal}
        title={copy.checkEmailTitle}
        description={copy.resetLinkSent}
        announce
      >
        <Button
          type="button"
          variant="brand"
          className={`mt-5 ${recoveryButtonClass}`}
          onClick={() => setSent(false)}
        >
          {copy.requestNewLink}
        </Button>
        <p className="mt-4 text-sm leading-relaxed text-[#52688d]">
          {portal === "workforce" ? (
            copy.recoveryWorkforceHelp
          ) : (
            <>
              {copy.recoveryClientHelp}{" "}
              <Link
                href={contactPath}
                className={`rounded-sm font-semibold text-[#253f8c] underline-offset-2 hover:underline ${focusOutline}`}
              >
                {copy.recoveryContact}
              </Link>
            </>
          )}
        </p>
      </RecoveryStep>
    )
  if (unavailable)
    return (
      <RecoveryStep
        copy={copy}
        portal={portal}
        title={copy.recoveryUnavailableTitle}
        description={
          portal === "workforce"
            ? copy.recoveryWorkforceBody
            : copy.recoveryClientBody
        }
        announce
        primarySignIn={portal === "workforce"}
      >
        {portal === "client" && (
          <Button
            asChild
            variant="brand"
            className={`mt-5 ${recoveryButtonClass}`}
          >
            <Link href={contactPath}>{copy.recoveryContact}</Link>
          </Button>
        )}
      </RecoveryStep>
    )

  return (
    <RecoveryStep
      copy={copy}
      portal={portal}
      title={copy.recoveryTitle}
      description={copy.recoveryInstructions}
    >
      <Form
        className={recoveryFormClass}
        noValidate
        onSubmit={(event) => void submit(event)}
        aria-busy={pending}
      >
        <TextField
          id="recovery-email"
          label={copy.emailAddress}
          compact
          type="email"
          value={email}
          onChange={(value) => {
            setEmail(value)
            setError("")
          }}
          autoComplete="email"
          placeholder="name@example.com"
          maxLength={254}
          error={error}
        />
        <Button
          type="submit"
          variant="brand"
          className={recoveryButtonClass}
          disabled={pending || waitSeconds > 0}
        >
          {pending ? (
            <AuthButtonSpinner label={copy.emailActionPending} />
          ) : (
            cooldownLabel(copy.sendResetLink, waitSeconds)
          )}
        </Button>
      </Form>
    </RecoveryStep>
  )
}

function subscribeToResetToken(onChange: () => void) {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

function readResetToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? ""
}

function ResetForm({ copy, portal }: { copy: AuthCopy; portal: AuthPortal }) {
  const token = useSyncExternalStore(
    subscribeToResetToken,
    readResetToken,
    () => null,
  )
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [pending, setPending] = useState(false)
  const [complete, setComplete] = useState(false)
  /** The refused link. Another link pasted into this tab only changes the hash. */
  const [invalidToken, setInvalidToken] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState("")
  const [confirmationError, setConfirmationError] = useState("")
  const [submitError, setSubmitError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !token) return
    const issue = password
      ? newPasswordIssue(password, copy)
      : copy.passwordRequired
    const mismatch = !confirmation
      ? copy.confirmRequired
      : confirmation !== password
        ? copy.passwordMismatch
        : ""
    setPasswordError(issue ?? "")
    setConfirmationError(mismatch)
    if (issue || mismatch) return

    setPending(true)
    setSubmitError("")
    try {
      await resetPassword(token, password)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      )
      setPassword("")
      setConfirmation("")
      setComplete(true)
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 400 || error.status === 404)
      )
        setInvalidToken(token)
      else setSubmitError(recoveryError(error, copy))
    } finally {
      setPending(false)
    }
  }

  if (complete)
    return (
      <RecoveryStep
        copy={copy}
        portal={portal}
        title={copy.resetCompleteTitle}
        description={copy.resetComplete}
        announce
        primarySignIn
      />
    )
  if (token === null)
    return (
      <RecoveryStep
        copy={copy}
        portal={portal}
        title={copy.newPasswordTitle}
        description={copy.emailActionPending}
        announce
      />
    )
  if (invalidToken === token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return (
      <RecoveryStep
        copy={copy}
        portal={portal}
        title={copy.resetLinkInvalidTitle}
        description={copy.resetLinkInvalid}
        announce
      >
        <Button
          asChild
          variant="brand"
          className={`mt-5 ${recoveryButtonClass}`}
        >
          <Link
            href={
              portal === "workforce"
                ? "/forgot-password?portal=workforce"
                : "/forgot-password"
            }
          >
            {copy.requestNewLink}
          </Link>
        </Button>
      </RecoveryStep>
    )
  }

  return (
    <RecoveryStep copy={copy} portal={portal} title={copy.newPasswordTitle}>
      <Form
        className={recoveryFormClass}
        noValidate
        onSubmit={(event) => void submit(event)}
        aria-busy={pending}
      >
        <PasswordField
          id="reset-password"
          label={copy.newPassword}
          compact
          value={password}
          onChange={(value) => {
            setPassword(value)
            setPasswordError("")
          }}
          autoComplete="new-password"
          helperText={copy.passwordHint}
          error={passwordError}
          copy={copy}
        />
        <PasswordField
          id="confirm-reset-password"
          label={copy.confirmPassword}
          compact
          value={confirmation}
          onChange={(value) => {
            setConfirmation(value)
            setConfirmationError("")
          }}
          autoComplete="new-password"
          error={confirmationError}
          copy={copy}
        />
        <FieldError id="reset-password-form" message={submitError} />
        <Button
          type="submit"
          variant="brand"
          className={recoveryButtonClass}
          disabled={pending}
        >
          {pending ? (
            <AuthButtonSpinner label={copy.emailActionPending} />
          ) : (
            copy.resetPasswordButton
          )}
        </Button>
      </Form>
    </RecoveryStep>
  )
}
