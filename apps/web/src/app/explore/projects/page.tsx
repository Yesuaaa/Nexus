import type { Metadata } from "next"
import { LandingContact } from "@/features/landing/components/landing-contact"
import { listPublicProjects } from "@/features/projects/api/project-showcase.server"
import { PublicProjectsPage } from "@/features/projects/pages/public-projects-page"
import { PublicServicesShell } from "@/features/public-services/components/public-services-shell"

export const metadata: Metadata = { title: "Projects | EXP Digital Solutions" }

export default async function Page() {
  const projects = await listPublicProjects()

  return (
    <PublicServicesShell>
      <PublicProjectsPage projects={projects} />
      <LandingContact href="/explore/services" />
    </PublicServicesShell>
  )
}
