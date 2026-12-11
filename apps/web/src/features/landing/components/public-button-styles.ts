export const publicPrimaryHoverClass = [
  "border-(--landing-action) bg-(--landing-action) text-white [transition:background_500ms_ease-in-out,color_500ms_ease-in-out]",
  "hover:bg-transparent hover:text-(color:--landing-action) focus-visible:bg-transparent focus-visible:text-(color:--landing-action)",
  "[&_svg]:shrink-0 [&_svg]:[transition:transform_500ms_ease-in-out]",
  "[&:hover_svg]:[transform:translateX(5px)] [&:focus-visible_svg]:[transform:translateX(5px)]",
  "motion-reduce:transition-none motion-reduce:[&_svg]:transition-none",
].join(" ")

export const buttonPrimaryClass = [
  "relative isolate inline-flex min-h-13 max-w-full shrink-0 items-center justify-center gap-6 rounded-[4px] border [padding:14px_22px] text-[13px] font-medium whitespace-nowrap",
  publicPrimaryHoverClass,
  "max-[1101px]:gap-4 max-[1101px]:px-4.5 max-[1101px]:text-[12px]",
].join(" ")
