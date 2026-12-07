import { Dropdown, type DropdownOption } from "@/components/ui/dropdown"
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
}: {
  language: AuthLanguage
  copy: AuthCopy
  onChange: (language: AuthLanguage) => void
}) {
  return (
    <Dropdown
      value={language}
      options={languageOptions}
      onChange={onChange}
      label={copy.language}
      className="w-[120px] shrink-0"
      menuClassName="[&_button]:relative [&_button]:justify-center [&_button]:px-7 [&_button>span]:whitespace-nowrap [&_button>svg]:absolute [&_button>svg]:right-3"
      triggerClassName={`h-11 w-full min-w-0 justify-center gap-2 border-0 bg-transparent px-3 text-[13px] whitespace-nowrap text-[#26395e] shadow-none hover:bg-transparent ${focusOutline}`}
    />
  )
}

export function AuthHeader({
  copy,
  language,
  onLanguageChange,
  workforce = false,
}: {
  copy: AuthCopy
  language: AuthLanguage
  onLanguageChange: (language: AuthLanguage) => void
  workforce?: boolean
}) {
  return (
    <header
      className={
        workforce
          ? "flex h-[73px] items-center px-8 text-[13px] max-[850px]:px-6"
          : "flex h-12 items-center justify-end px-6 text-[13px] sm:px-9"
      }
    >
      <div
        className={
          workforce
            ? "flex w-full items-center justify-between"
            : "flex w-full justify-end"
        }
      >
        {workforce && (
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Converyn home">
              <Brand className="" />
            </Link>
            <span className="rounded bg-[#253f8c] px-2 py-1 text-[10px] font-bold tracking-wider text-white">
              STAFF
            </span>
          </div>
        )}
        <div className="flex items-center gap-3 sm:gap-6">
          <LanguagePicker
            language={language}
            copy={copy}
            onChange={onLanguageChange}
          />
        </div>
      </div>
    </header>
  )
}
