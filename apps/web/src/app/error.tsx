"use client"

import { UnexpectedError } from "@/components/ui/unexpected-error"

export default function AppError({ retry }: { retry: () => void }) {
  return <UnexpectedError retry={retry} />
}
