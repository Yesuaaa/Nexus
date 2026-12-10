export type ShowcaseCard = {
  slug: string
  name: string
  client: string
  type: string
  image: string
  fictional: boolean
}

export function showcaseStats(projects: ShowcaseCard[]) {
  return [
    { value: projects.length, label: "Showcase projects" },
    {
      value: new Set(
        projects
          .map((project) => project.client.trim().toLowerCase())
          .filter(Boolean),
      ).size,
      label: "Featured brands",
    },
    {
      value: new Set(
        projects
          .map((project) => project.type.trim().toLowerCase())
          .filter(Boolean),
      ).size,
      label: "Project types",
    },
  ]
}

export type ShowcaseProject = ShowcaseCard & {
  year: number | null
  description: string
  galleryLayout: string
  additionalImages: string[]
}

export type ShowcaseEntryInput = ShowcaseProject & {
  position: number
  published: boolean
  featured: boolean
}

export type ShowcaseEntry = ShowcaseEntryInput & {
  id: string
  version: number
  archivedAt: string | null
}

/**
 * Carries unsaved edits onto a newer saved version: whatever the person left
 * alone takes the latest value. The gallery moves as a whole, because its
 * layout decides how many images it needs.
 */
export function mergeShowcaseEdits(
  opened: ShowcaseEntry,
  typed: ShowcaseEntryInput,
  latest: ShowcaseEntry,
): ShowcaseEntry {
  const keep = <Field extends keyof ShowcaseEntryInput>(field: Field) =>
    typed[field] === opened[field] ? latest[field] : typed[field]
  const gallery =
    typed.galleryLayout === opened.galleryLayout &&
    typed.image === opened.image &&
    typed.additionalImages.length === opened.additionalImages.length &&
    typed.additionalImages.every(
      (image, index) => image === opened.additionalImages[index],
    )
      ? latest
      : typed
  return {
    ...latest,
    name: keep("name"),
    slug: keep("slug"),
    client: keep("client"),
    type: keep("type"),
    year: keep("year"),
    description: keep("description"),
    published: keep("published"),
    featured: keep("featured"),
    fictional: keep("fictional"),
    image: gallery.image,
    galleryLayout: gallery.galleryLayout,
    additionalImages: gallery.additionalImages,
  }
}
