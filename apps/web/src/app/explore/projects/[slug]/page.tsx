import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PublicServicesShell } from "@/features/public-services/components/public-services-shell"
import { readPublicProject } from "@/features/projects/api/project-showcase.server"
import { PublicProjectDetailPage } from "@/features/projects/pages/public-project-detail-page"

export async function generateMetadata({
  params,
}: PageProps<"/explore/projects/[slug]">): Promise<Metadata> {
  const project = await readPublicProject((await params).slug)
  return project && project !== "missing"
    ? {
        title: `${project.name} | EXP Digital Solutions`,
        description: project.description,
      }
    : { title: "Projects | EXP Digital Solutions" }
}

export default async function ProjectDetailPage({
  params,
}: PageProps<"/explore/projects/[slug]">) {
  const project = await readPublicProject((await params).slug)
  if (project === "missing") notFound()

  return (
    <PublicServicesShell>
      <PublicProjectDetailPage project={project} />
    </PublicServicesShell>
  )
}
