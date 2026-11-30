"use client";

import { useCallback, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { useServerState } from "@/hooks/use-server-state";
import { listSettingsNotifications, type SettingsNotification } from "@/services/settings-api";

function label(action: string): string {
  return action.replaceAll("_", " ").replaceAll(".", " · ");
}

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const loadNotifications = useCallback(() => listSettingsNotifications(), []);
  const { data, error, loading, reload } = useServerState<readonly SettingsNotification[]>(loadNotifications, { enabled: open, initialData: [] });
  const items = data ?? [];

  function toggle() {
    if (open) setOpen(false);
    else {
      setOpen(true);
      reload();
    }
  }

  return <div className="notification-menu">
    <button className="dashboard-notification" type="button" aria-label="Notifications" aria-expanded={open} onClick={toggle}><Icon name="document" />{items.length > 0 && <i />}</button>
    {open && <section className="notification-popover" aria-label="Recent notifications"><header><div><small>Workspace events</small><h2>Notifications</h2></div><button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button></header><div>{loading ? <p>Loading notifications…</p> : error ? <p role="alert">{error instanceof Error ? error.message : "Notifications could not be loaded."}</p> : items.length > 0 ? items.map((item) => <article key={item.id}><span className={`notification-outcome notification-outcome--${item.outcome}`} /><div><strong>{label(item.action)}</strong><small>{item.target_type}{item.target_id ? ` #${item.target_id}` : ""} · {item.interface.toUpperCase()}</small></div><time dateTime={item.occurred_at}>{new Date(item.occurred_at).toLocaleDateString()}</time></article>) : <p>No recent workspace events.</p>}</div><footer><Link href="/audit" onClick={() => setOpen(false)}>View complete audit log <Icon name="arrow" /></Link></footer></section>}
  </div>;
}
