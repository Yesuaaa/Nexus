import type { Metadata } from "next"
import { LandingPage } from "@/features/landing/components/landing-page"
import { listPublicProjects } from "@/features/projects/api/project-showcase.server"

export const metadata: Metadata = {
  title: "Converyn | Your next idea. Made possible.",
  description:
    "Connect your next idea with creative thinking, digital marketing, and web expertise. Discover a new direction with Converyn.",
}

export default async function HomePage() {
  const [featured, showcase] = await Promise.all([
    listPublicProjects(true),
    listPublicProjects(),
  ])
  return <LandingPage projects={featured ?? []} showcase={showcase} />
}
