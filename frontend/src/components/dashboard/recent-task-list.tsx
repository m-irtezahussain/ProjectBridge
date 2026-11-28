import type { CSSProperties } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import type { DashboardSummary } from "@/services/dashboard-api";

export function RecentTaskList({ tasks }: Readonly<{ tasks: DashboardSummary["recent_tasks"] }>) {
  return (
    <section className="dashboard-card deadline-list dashboard-enter" style={{ "--i": 8 } as CSSProperties}>
      <header className="dashboard-card__header"><div><span>Work queue</span><h2>Recent open tasks</h2></div><Link href="/projects">View projects <Icon name="arrow" /></Link></header>
      <div>
        {tasks.map((task) => (
          <Link href={`/projects/${task.project_id}`} key={task.id}>
            <span className={`recent-task-priority recent-task-priority--${task.priority}`}><Icon name={task.source_document_id ? "document" : "check"} /></span>
            <p><strong>{task.title}</strong><span>{task.project_name}</span></p>
            <em>{task.status}</em><Icon name="chevron" />
          </Link>
        ))}
        {tasks.length === 0 && <div className="dashboard-card-empty"><Icon name="check" /><p>No open tasks.</p><Link href="/projects">Open projects</Link></div>}
      </div>
      <aside className="mcp-status" id="integrations"><span><Icon name="command" /></span><p><strong>Shared workspace core</strong><small>Web and MCP activity use the same tenant-scoped data</small></p><i /></aside>
    </section>
  );
}
