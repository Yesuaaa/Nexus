const publicPrimaryColors =
  "border-(--landing-action) bg-(--landing-action) text-white hover:bg-transparent hover:text-(color:--landing-action) focus-visible:bg-transparent focus-visible:text-(color:--landing-action)"

export const publicArrowMotionClass =
  "[&_svg.lucide-arrow-up-right]:shrink-0 [&_svg.lucide-arrow-up-right]:transition-transform [&_svg.lucide-arrow-up-right]:duration-500 motion-safe:[&_svg.lucide-arrow-up-right]:translate-x-(--public-arrow-offset) motion-safe:hover:[--public-arrow-offset:5px] motion-safe:focus-visible:[--public-arrow-offset:5px] motion-reduce:[&_svg.lucide-arrow-up-right]:transition-none"

export const publicActionClass = [
  "h-auto rounded-[4px] border focus-visible:ring-(--landing-focus)",
  publicPrimaryColors,
  publicArrowMotionClass,
].join(" ")

export const buttonPrimaryClass = [
  "relative isolate inline-flex min-h-13 max-w-full shrink-0 items-center justify-center gap-6 rounded-[4px] border [padding:14px_22px] text-[13px] font-medium whitespace-nowrap",
  publicPrimaryColors,
  publicArrowMotionClass,
  "transition-colors duration-500 ease-in-out motion-reduce:transition-none",
  "max-[1101px]:gap-4 max-[1101px]:px-4.5 max-[1101px]:text-[12px]",
].join(" ")
