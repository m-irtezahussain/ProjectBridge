import type { CSSProperties } from "react";

import type { CSSProperties as ReactCSSProperties } from "react";
import type { DashboardSummary } from "@/services/dashboard-api";

type DonutProperties = ReactCSSProperties & { "--task-donut": string };

export function TaskOverview({ breakdown, total, completed }: Readonly<{
  breakdown: DashboardSummary["task_breakdown"];
  total: number;
  completed: number;
}>) {
  const items = [
    { label: "In progress", value: breakdown.in_process, color: "lime" },
    { label: "In review", value: breakdown.in_review, color: "violet" },
    { label: "To do", value: breakdown.todo, color: "muted" },
    { label: "Done", value: breakdown.done, color: "blue" },
  ] as const;
  const todoEnd = total ? breakdown.todo / total * 100 : 0;
  const processEnd = total ? todoEnd + breakdown.in_process / total * 100 : 0;
  const reviewEnd = total ? processEnd + breakdown.in_review / total * 100 : 0;
  const donut = `conic-gradient(#525b55 0 ${todoEnd}%, var(--accent) ${todoEnd}% ${processEnd}%, var(--violet) ${processEnd}% ${reviewEnd}%, #73cfff ${reviewEnd}% 100%)`;
  const completion = total ? Math.round(completed / total * 100) : 0;
  return (
    <section className="dashboard-card task-overview dashboard-enter" id="tasks" style={{ "--i": 6 } as CSSProperties}>
      <header className="dashboard-card__header"><div><span>Workload</span><h2>Task overview</h2></div><small>All active projects</small></header>
      <div className="task-chart">
        <div className="task-donut" style={{ "--task-donut": donut } as DonutProperties}><span><strong>{total}</strong><small>Total tasks</small></span></div>
        <ul>{items.map((item) => <li key={item.label}><i className={`task-color task-color--${item.color}`} /><span>{item.label}</span><strong>{item.value}</strong></li>)}</ul>
      </div>
      <div className="task-throughput"><span><b>{completion}%</b> overall completion</span><small>{completed} completed</small></div>
    </section>
  );
}
