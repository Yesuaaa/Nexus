/** The selected value and the invisible list of labels share the same grid cell. */
export const optionLabelGrid =
  "grid max-w-full grid-cols-[minmax(0,1fr)_auto] text-left [&>span:first-child]:col-start-1 [&>span:first-child]:row-start-1 [&>svg:last-child]:col-start-2 [&>svg:last-child]:row-start-1"

export function OptionLabelSize({ labels }: { labels: string }) {
  return (
    <i
      aria-hidden="true"
      data-option-labels={labels}
      className="pointer-events-none invisible col-start-1 row-start-1 h-0 overflow-hidden whitespace-pre not-italic before:content-[attr(data-option-labels)]"
    />
  )
}
