export function ServicesHeroCopy({
  headingId,
  description,
}: {
  headingId: string
  description: string
}) {
  return (
    <>
      <h1 id={headingId} className="flex flex-col items-start">
        <span data-services-hero-copy="headline">BEYOND DESIGN.</span>{" "}
        <span data-services-hero-copy="accent" className="!text-[#203f8c]">
          BEYOND DEVELOPMENT.
        </span>
      </h1>
      <p data-services-hero-copy="description">{description}</p>
    </>
  )
}
