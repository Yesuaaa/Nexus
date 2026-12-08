import { Pill } from "@/components/ui/pill"
import type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"
import { bookingStatuses } from "../model/booking-status"

export function BookingStatusPill({
  status,
  label,
  className,
}: {
  status: ServiceRequestStatus
  label?: string
  className?: string
}) {
  const info = bookingStatuses[status]
  return (
    <Pill tone={info.tone} className={className}>
      {label ?? info.label}
    </Pill>
  )
}
