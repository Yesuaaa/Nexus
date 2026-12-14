import { LoaderCircle } from "lucide-react"

export function AuthButtonSpinner({ label }: { label: string }) {
  return (
    <>
      <LoaderCircle
        aria-hidden="true"
        className="size-5 animate-spin motion-reduce:animate-none"
      />
      <span className="sr-only">{label}</span>
    </>
  )
}
