import type { CSSProperties } from "react";
import Link from "next/link";

import type { DashboardSummary } from "@/services/dashboard-api";

function initials(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function actionLabel(action: string): string {
  return action.replaceAll("_", " ").replaceAll(".", " · ");
}

function relativeTime(value: string): string {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function ActivityFeed({ activity }: Readonly<{ activity: DashboardSummary["activity"] }>) {
  return (
    <section className="dashboard-card activity-feed dashboard-enter" style={{ "--i": 7 } as CSSProperties}>
      <header className="dashboard-card__header"><div><span>Workspace</span><h2>Recent activity</h2></div><i className="live-indicator">Live</i></header>
      <div className="activity-list">
        {activity.map((event) => {
          const actor = event.actor_name ?? (event.actor_user_id ? `User #${event.actor_user_id}` : event.interface.toUpperCase());
          return <article key={event.id}>
            <b className={`activity-avatar${event.actor_user_id === null ? " activity-avatar--ai" : ""}`}>{initials(actor) || "PB"}</b>
            <p><strong>{actor}</strong><span>{actionLabel(event.action)} <em>{event.target_type}{event.target_id ? ` #${event.target_id}` : ""}</em></span></p>
            <time dateTime={event.occurred_at}>{relativeTime(event.occurred_at)}</time>
          </article>
        })}
        {activity.length === 0 && <div className="dashboard-card-empty"><p>No recorded activity yet.</p><Link href="/audit">Open audit log</Link></div>}
      </div>
    </section>
  );
}
