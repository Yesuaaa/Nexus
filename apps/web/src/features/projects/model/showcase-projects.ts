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
