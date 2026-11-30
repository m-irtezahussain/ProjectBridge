"use client";

import { Fragment, useCallback, useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { PermissionDeniedState } from "@/components/ui/route-state";
import { ApiError, hasApiStatus } from "@/services/api-client";
import {
  listAuditEvents,
  type AuditEvent,
  type AuditEventListOptions,
} from "@/services/audit-api";
import type { ActionOrigin } from "@/services/documents-api";

const PAGE_SIZE = 25;
const interfaces = new Set<ActionOrigin>(["rest", "mcp", "worker"]);

function nonnegativeInteger(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function positiveInteger(value: string | null): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function startOfDay(value: string): string | undefined {
  return value ? new Date(`${value}T00:00:00.000`).toISOString() : undefined;
}

function endOfDay(value: string): string | undefined {
  return value ? new Date(`${value}T23:59:59.999`).toISOString() : undefined;
}

function actorLabel(event: AuditEvent): string {
  return event.actor_user_id === null ? "System" : `User #${event.actor_user_id}`;
}

function targetLabel(event: AuditEvent): string {
  return event.target_id === null ? event.target_type : `${event.target_type} #${event.target_id}`;
}

function interfaceLabel(value: ActionOrigin): string {
  if (value === "mcp") return "MCP";
  if (value === "rest") return "Web API";
  return "Worker";
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return "You are not authorized to view this workspace audit log.";
  }
  return error instanceof Error ? error.message : "The audit log could not be loaded.";
}

export function AuditView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const offset = nonnegativeInteger(searchParams.get("offset"));
  const requestedInterface = searchParams.get("interface");
  const interfaceFilter = requestedInterface && interfaces.has(requestedInterface as ActionOrigin)
    ? requestedInterface as ActionOrigin
    : undefined;
  const action = searchParams.get("action") ?? "";
  const outcome = searchParams.get("outcome") ?? "";
  const targetType = searchParams.get("target_type") ?? "";
  const targetId = positiveInteger(searchParams.get("target_id"));
  const actorId = positiveInteger(searchParams.get("actor_user_id"));
  const occurredFrom = searchParams.get("from") ?? "";
  const occurredTo = searchParams.get("to") ?? "";

  const [items, setItems] = useState<AuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [draftAction, setDraftAction] = useState(action);
  const [draftTargetType, setDraftTargetType] = useState(targetType);
  const [draftTargetId, setDraftTargetId] = useState(targetId?.toString() ?? "");
  const [draftActorId, setDraftActorId] = useState(actorId?.toString() ?? "");

  const replaceParams = useCallback((changes: Readonly<Record<string, string | null>>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (!value) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    setPermissionDenied(false);
    const options: AuditEventListOptions = {
      limit: PAGE_SIZE,
      offset,
      interface: interfaceFilter,
      action: action || undefined,
      outcome: outcome || undefined,
      target_type: targetType || undefined,
      target_id: targetId,
      actor_user_id: actorId,
      occurred_from: startOfDay(occurredFrom),
      occurred_to: endOfDay(occurredTo),
    };
    try {
      const page = await listAuditEvents(options);
      setItems([...page.items]);
      setTotal(page.total);
      setExpandedId(null);
      if (offset > 0 && page.items.length === 0 && page.total > 0) {
        replaceParams({ offset: String(Math.floor((page.total - 1) / PAGE_SIZE) * PAGE_SIZE) });
      }
    } catch (loadError) {
      setPermissionDenied(hasApiStatus(loadError, 403));
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [action, actorId, interfaceFilter, occurredFrom, occurredTo, offset, outcome, replaceParams, setError, setExpandedId, setItems, setLoading, setPermissionDenied, setTotal, targetId, targetType]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadEvents(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDraftAction(action);
      setDraftTargetType(targetType);
      setDraftTargetId(targetId?.toString() ?? "");
      setDraftActorId(actorId?.toString() ?? "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [action, actorId, targetId, targetType]);

  function applyTextFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    replaceParams({
      action: draftAction.trim() || null,
      target_type: draftTargetType.trim() || null,
      target_id: positiveInteger(draftTargetId)?.toString() ?? null,
      actor_user_id: positiveInteger(draftActorId)?.toString() ?? null,
      offset: null,
    });
  }

  function clearFilters() {
    setDraftAction("");
    setDraftTargetType("");
    setDraftTargetId("");
    setDraftActorId("");
    router.replace(pathname, { scroll: false });
  }

  const hasFilters = Boolean(interfaceFilter || action || outcome || targetType || targetId || actorId || occurredFrom || occurredTo);
  const firstResult = total === 0 ? 0 : offset + 1;
  const lastResult = Math.min(offset + items.length, total);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (!loading && permissionDenied) return <PermissionDeniedState module="Audit log" />;

  return (
    <main className="audit-page" id="main-content">
      <section className="audit-heading dashboard-enter">
        <div><span className="eyebrow">Append-only history</span><h1>Audit log</h1><p>Review authorized activity across the web app, MCP clients, and background workers.</p></div>
        <span className="audit-authorized"><Icon name="lock" />Tenant scoped</span>
      </section>

      <form className="audit-filters" onSubmit={applyTextFilters}>
        <label><span>Interface</span><select value={interfaceFilter ?? ""} onChange={(event) => replaceParams({ interface: event.target.value || null, offset: null })}><option value="">All interfaces</option><option value="rest">Web API</option><option value="mcp">MCP</option><option value="worker">Worker</option></select></label>
        <label><span>Outcome</span><select value={outcome} onChange={(event) => replaceParams({ outcome: event.target.value || null, offset: null })}><option value="">All outcomes</option><option value="success">Success</option><option value="denied">Denied</option><option value="failure">Failure</option><option value="conflict">Conflict</option><option value="duplicate">Duplicate</option></select></label>
        <label><span>Action</span><input value={draftAction} onChange={(event) => setDraftAction(event.target.value)} placeholder="project.update" maxLength={100} /></label>
        <label><span>Target type</span><input value={draftTargetType} onChange={(event) => setDraftTargetType(event.target.value)} placeholder="project" maxLength={50} /></label>
        <label><span>Target ID</span><input type="number" min="1" value={draftTargetId} onChange={(event) => setDraftTargetId(event.target.value)} placeholder="Any" /></label>
        <label><span>Actor ID</span><input type="number" min="1" value={draftActorId} onChange={(event) => setDraftActorId(event.target.value)} placeholder="Any" /></label>
        <label><span>From</span><input type="date" value={occurredFrom} max={occurredTo || undefined} onChange={(event) => replaceParams({ from: event.target.value || null, offset: null })} /></label>
        <label><span>To</span><input type="date" value={occurredTo} min={occurredFrom || undefined} onChange={(event) => replaceParams({ to: event.target.value || null, offset: null })} /></label>
        <div className="audit-filter-actions"><button type="submit">Apply exact filters</button><button type="button" onClick={clearFilters} disabled={!hasFilters}>Clear</button></div>
      </form>

      <section className="audit-results-bar" aria-live="polite"><span>{firstResult}–{lastResult} of {total} events</span><small>Details are centrally redacted before storage.</small></section>
      {error && <section className="documents-error" role="alert"><Icon name="lock" /><div><strong>Audit events are unavailable</strong><p>{error}</p></div><button type="button" onClick={() => void loadEvents()}>Try again</button></section>}

      <section className="audit-table-wrap">
        <table className="audit-table">
          <thead><tr><th>Actor</th><th>Interface</th><th>Action</th><th>Target</th><th>Outcome</th><th>Timestamp</th><th><span className="sr-only">Details</span></th></tr></thead>
          <tbody>
            {loading ? Array.from({ length: 5 }, (_, index) => <tr className="audit-row-loading" key={index}><td colSpan={7}><i /></td></tr>) : items.map((event) => (
              <Fragment key={event.id}>
                <tr>
                  <td><strong>{actorLabel(event)}</strong><small>{event.actor_user_id === null ? "Automated principal" : `ID ${event.actor_user_id}`}</small></td>
                  <td><span className={`audit-interface audit-interface--${event.interface}`}>{interfaceLabel(event.interface)}</span></td>
                  <td><code>{event.action}</code></td>
                  <td>{targetLabel(event)}</td>
                  <td><span className={`audit-outcome audit-outcome--${event.outcome}`}>{event.outcome}</span></td>
                  <td><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString()}</time></td>
                  <td><button className="audit-details-toggle" type="button" aria-expanded={expandedId === event.id} aria-controls={`audit-details-${event.id}`} onClick={() => setExpandedId((current) => current === event.id ? null : event.id)}>{expandedId === event.id ? "Hide" : "Details"}</button></td>
                </tr>
                {expandedId === event.id && <tr className="audit-details-row" id={`audit-details-${event.id}`}><td colSpan={7}><div><dl><div><dt>Event ID</dt><dd>{event.id}</dd></div><div><dt>Business ID</dt><dd>{event.business_id}</dd></div><div><dt>Target</dt><dd>{targetLabel(event)}</dd></div></dl>{event.details ? <pre>{JSON.stringify(event.details, null, 2)}</pre> : <p>No additional details were recorded for this event.</p>}</div></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!loading && items.length === 0 && !error && <div className="audit-empty"><Icon name="search" /><h2>No audit events found</h2><p>{hasFilters ? "No events match these exact filters." : "Workspace activity will appear here as it is recorded."}</p>{hasFilters && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}
      </section>

      {!loading && total > 0 && <nav className="discovery-pagination" aria-label="Audit event pages"><button type="button" disabled={offset === 0} onClick={() => replaceParams({ offset: String(Math.max(0, offset - PAGE_SIZE)) })}>Previous</button><span>Page {Math.floor(offset / PAGE_SIZE) + 1} of {totalPages}</span><button type="button" disabled={offset + items.length >= total} onClick={() => replaceParams({ offset: String(offset + PAGE_SIZE) })}>Next</button></nav>}
    </main>
  );
}
