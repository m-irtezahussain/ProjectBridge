"use client";

import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { MetricCard } from "@/components/dashboard/metric-card";
import { ProjectHealth } from "@/components/dashboard/project-health";
import { RecentTaskList } from "@/components/dashboard/recent-task-list";
import { TaskOverview } from "@/components/dashboard/task-overview";
import { Icon } from "@/components/ui/icon";
import { PermissionDeniedState } from "@/components/ui/route-state";
import type { DashboardMetric } from "@/data/dashboard";
import { useServerState } from "@/hooks/use-server-state";
import { hasApiStatus } from "@/services/api-client";
import { getDashboardSummary, type DashboardSummary } from "@/services/dashboard-api";

function percentage(part: number, total: number): string {
  return total > 0 ? `${Math.round(part / total * 100)}%` : "0%";
}

function metricsFor(summary: DashboardSummary): readonly DashboardMetric[] {
  const { metrics } = summary;
  return [
    { label: "Active projects", value: String(metrics.active_projects), detail: `${metrics.total_projects} total projects`, trend: percentage(metrics.active_projects, metrics.total_projects), icon: "layers", tone: "lime" },
    { label: "Open tasks", value: String(metrics.open_tasks), detail: `${metrics.total_tasks} total tasks`, trend: percentage(metrics.open_tasks, metrics.total_tasks), icon: "check", tone: "violet" },
    { label: "Documents indexed", value: String(metrics.indexed_documents), detail: `${metrics.total_documents} source documents`, trend: percentage(metrics.indexed_documents, metrics.total_documents), icon: "document", tone: "amber" },
    { label: "Completed tasks", value: String(metrics.completed_tasks), detail: "Across active projects", trend: percentage(metrics.completed_tasks, metrics.total_tasks), icon: "check", tone: "blue" },
  ];
}

export function DashboardView({ firstName }: Readonly<{ firstName: string }>) {
  const { data: summary, error, loading, reload } = useServerState<DashboardSummary>(getDashboardSummary);
  const permissionDenied = hasApiStatus(error, 403);

  if (loading) {
    return <main className="dashboard-content dashboard-real-loading" id="main-content" aria-label="Loading workspace dashboard"><header /><section><i /><i /><i /><i /></section><article /><article /></main>;
  }

  if (!summary) {
    if (permissionDenied) return <PermissionDeniedState module="Dashboard" />;
    return <main className="dashboard-content" id="main-content"><section className="projects-error dashboard-data-error" role="alert"><Icon name="layers" /><div><strong>Dashboard unavailable</strong><p>{error instanceof Error ? error.message : "Workspace data could not be loaded."}</p></div><button type="button" onClick={reload}>Try again</button></section></main>;
  }

  return (
    <main className="dashboard-content" id="main-content">
      <section className="dashboard-intro dashboard-enter"><div><span className="eyebrow">Workspace overview</span><h1>Welcome back, {firstName}.</h1><p>Live project, task, document, and activity data from this workspace.</p></div><div className="dashboard-intro__status"><i /><span><strong>Live workspace data</strong><small>Tenant-scoped API summary</small></span></div></section>
      <section className="dashboard-metrics" aria-label="Workspace metrics">{metricsFor(summary).map((metric, index) => <MetricCard metric={metric} index={index + 1} key={metric.label} />)}</section>
      <div className="dashboard-grid dashboard-grid--primary"><ProjectHealth projects={summary.projects} /><TaskOverview breakdown={summary.task_breakdown} total={summary.metrics.total_tasks} completed={summary.metrics.completed_tasks} /></div>
      <div className="dashboard-grid dashboard-grid--secondary"><ActivityFeed activity={summary.activity} /><RecentTaskList tasks={summary.recent_tasks} /></div>
    </main>
  );
}
