import type { CSSProperties } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import type { DashboardSummary } from "@/services/dashboard-api";

export function ProjectHealth({ projects }: Readonly<{ projects: DashboardSummary["projects"] }>) {
  return (
    <section className="dashboard-card project-health dashboard-enter" id="projects" style={{ "--i": 5 } as CSSProperties}>
      <header className="dashboard-card__header">
        <div><span>Portfolio</span><h2>Project health</h2></div>
        <Link href="/projects">View all <Icon name="arrow" /></Link>
      </header>
      <div className="project-table" role="table" aria-label="Project health">
        <div className="project-table__head" role="row"><span>Project</span><span>Progress</span><span>Tasks</span><span>Status</span><span>Open</span></div>
        {projects.map((project, index) => (
          <Link className="project-row" role="row" href={`/projects/${project.id}`} key={project.id}>
            <div><i className={`project-dot project-dot--${index + 1}`} /><span><strong>{project.name}</strong><small>Project #{project.id}</small></span></div>
            <div className="project-progress"><span><i style={{ width: `${project.progress}%` }} /></span><b>{project.progress}%</b></div>
            <span className="project-task-count">{project.task_completed}/{project.task_total}</span>
            <em className={`project-status project-status--${project.status.toLowerCase().replaceAll(" ", "-")}`}>{project.status}</em>
            <strong className="project-open-count">{project.task_total - project.task_completed}</strong>
          </Link>
        ))}
        {projects.length === 0 && <div className="dashboard-card-empty"><Icon name="layers" /><p>No projects yet.</p><Link href="/projects">Create a project</Link></div>}
      </div>
    </section>
  );
}
