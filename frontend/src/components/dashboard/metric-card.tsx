import type { CSSProperties } from "react";

import type { DashboardMetric } from "@/data/dashboard";

export function MetricCard({ metric, index }: Readonly<{ metric: DashboardMetric; index: number }>) {
  return (
    <article className={`dashboard-metric dashboard-enter dashboard-metric--${metric.tone}`} style={{ "--i": index } as CSSProperties}>
      <span>{metric.label}</span>
      <div><strong>{metric.value}</strong><b>{metric.trend}</b></div>
      <small>{metric.detail}</small>
    </article>
  );
}
