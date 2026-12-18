import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import type { CatalogView } from "@/features/landing/components/public-catalog"
import { publicArrowMotionClass } from "@/features/landing/components/public-button-styles"
import type { ShowcaseCard } from "../model/showcase-projects"
import { ProjectCover } from "./project-cover"
import { ProjectName } from "./project-name"

export function ProjectShowcaseCard({
  project,
  view,
}: {
  project: ShowcaseCard
  view: CatalogView
}) {
  return (
    <li>
      <Link
        href={`/explore/projects/${project.slug}`}
        aria-label={`View ${project.name} project details`}
        className={`public-catalog-entry group ${publicArrowMotionClass}`}
      >
        <ProjectCover
          image={project.image}
          sizes={
            view === "list"
              ? "(max-width: 539px) 110px, 200px"
              : "(max-width: 539px) 100vw, (max-width: 850px) 50vw, 33vw"
          }
          className="public-catalog-visual"
        />
        <ProjectName name={project.name} />
        <p>
          {project.type}
          {project.fictional && " · Concept project"}
        </p>
        <ArrowUpRight
          className="public-catalog-action"
          size={17}
          aria-hidden="true"
        />
      </Link>
    </li>
  )
}
