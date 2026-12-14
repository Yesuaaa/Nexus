import { Dropdown, type DropdownOption } from "@/components/ui/dropdown"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import { focusOutline } from "../styles/auth-styles"
import type { AuthLanguage } from "../model/types"
import { Brand } from "./auth-fields"
import Link from "next/link"

const languageOptions: DropdownOption<AuthLanguage>[] = [
  { value: "en", label: "English" },
  { value: "fil", label: "Filipino" },
]

function LanguagePicker({
  language,
  copy,
  onChange,
  compact,
}: {
  language: AuthLanguage
  copy: AuthCopy
  onChange: (language: AuthLanguage) => void
  compact: boolean
}) {
  return (
    <Dropdown
      value={language}
      options={languageOptions}
      onChange={onChange}
      label={copy.language}
      align="right"
      className={compact ? "w-28 shrink-0" : "w-[120px] shrink-0"}
      menuClassName="[&_button]:relative [&_button]:justify-center [&_button]:px-7 [&_button>span]:whitespace-nowrap [&_button>svg]:absolute [&_button>svg]:right-3"
      triggerClassName={cn(
        "h-11 w-full min-w-0 justify-center gap-2 border-0 bg-transparent px-3 text-[13px] whitespace-nowrap text-[#26395e] shadow-none hover:bg-transparent hover:text-[#203f8c]",
        focusOutline,
      )}
    />
  )
}

export function AuthHeader({
  copy,
  language,
  onLanguageChange,
  variant = "client",
  showBrand = true,
}: {
  copy: AuthCopy
  language: AuthLanguage
  onLanguageChange: (language: AuthLanguage) => void
  variant?: "client" | "workforce-recovery" | "staff-login"
  showBrand?: boolean
}) {
  const workforceRecovery = variant === "workforce-recovery"
  return (
    <header
      className={cn(
        "flex shrink-0 items-center justify-between text-[13px]",
        variant === "staff-login" && "h-14 sm:h-16",
        workforceRecovery && "h-[73px] px-8 max-[850px]:px-6",
        variant === "client" && "h-14 px-6 sm:h-16 sm:px-7",
      )}
    >
      <div className="flex items-center gap-3">
        {showBrand && (
          <Link
            href="/"
            aria-label="EXP Digital Solutions home"
            data-auth-home-link
            className={cn("rounded-sm", focusOutline)}
          >
            <Brand
              className={
                workforceRecovery ? undefined : "mb-0 h-14 w-28 sm:h-16 sm:w-32"
              }
            />
          </Link>
        )}
        {workforceRecovery && (
          <span className="rounded bg-[#253f8c] px-2 py-1 text-[10px] font-bold tracking-wider text-white">
            STAFF
          </span>
        )}
      </div>
      <LanguagePicker
        language={language}
        copy={copy}
        onChange={onLanguageChange}
        compact={!workforceRecovery}
      />
    </header>
  )
}
