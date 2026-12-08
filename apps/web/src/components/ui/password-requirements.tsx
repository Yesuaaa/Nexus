import { Check } from "lucide-react"
import { PASSWORD_MIN_LENGTH } from "@/lib/validation"

export function PasswordRequirements({
  password,
  id,
}: {
  password: string
  id?: string
}) {
  const requirements = [
    {
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    { label: "An uppercase letter", met: /[A-Z]/.test(password) },
    { label: "A lowercase letter", met: /[a-z]/.test(password) },
    { label: "A number", met: /[0-9]/.test(password) },
    { label: "A special character", met: /[^A-Za-z0-9]/.test(password) },
  ]
  return (
    <div id={id} className="grid gap-2 text-xs text-muted-foreground">
      <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0">
        {requirements.map(({ label, met }) => (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`grid size-3.5 shrink-0 place-items-center rounded-full border ${met ? "border-green-700 text-green-700" : "border-current"}`}
            >
              {met && <Check size={10} />}
            </span>
            <span>
              {label}
              <span className="sr-only">{met ? " met" : " not met"}</span>
            </span>
          </li>
        ))}
      </ul>
      <span>Up to 1,024 bytes.</span>
    </div>
  )
}
