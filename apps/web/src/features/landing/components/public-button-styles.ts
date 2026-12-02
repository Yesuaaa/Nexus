export const publicPrimaryHoverClass = [
  "border-[#203f8c] bg-[#203f8c] text-white [transition:background_500ms_ease-in-out,color_500ms_ease-in-out]",
  "hover:bg-transparent hover:text-[#203f8c] focus-visible:bg-transparent focus-visible:text-[#203f8c]",
  "[&_svg]:shrink-0 [&_svg]:[transition:transform_500ms_ease-in-out]",
  "[&:hover_svg]:[transform:translateX(5px)] [&:focus-visible_svg]:[transform:translateX(5px)]",
  "motion-reduce:transition-none motion-reduce:[&_svg]:transition-none",
].join(" ")

export const buttonPrimaryClass = [
  "relative isolate inline-flex min-h-13 items-center justify-center gap-6 rounded-[4px] border [padding:14px_22px] text-[13px] font-medium",
  publicPrimaryHoverClass,
  "max-[1101px]:gap-4 max-[1101px]:px-4.5 max-[1101px]:text-[12px]",
].join(" ")
