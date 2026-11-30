"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { hasApiStatus } from "@/services/api-client";
import {
  getTaskSourceReference,
  type TaskRecord,
  type TaskSourceReference,
} from "@/services/tasks-api";

function interfaceLabel(value: string | null): string {
  if (value === "mcp") return "MCP";
  if (value === "rest") return "Web API";
  if (value === "worker") return "Worker";
  return "Not recorded";
}

function locationLabel(source: TaskSourceReference): string {
  const parts: string[] = [];
  if (source.page_number !== null) parts.push(`Page ${source.page_number}`);
  if (source.source_line_start !== null) {
    parts.push(source.source_line_end && source.source_line_end !== source.source_line_start
      ? `Lines ${source.source_line_start}–${source.source_line_end}`
      : `Line ${source.source_line_start}`);
  }
  return parts.join(" · ") || "Location not reported";
}

export function TaskSourceViewer({ task, onClose }: Readonly<{
  task: TaskRecord;
  onClose: () => void;
}>) {
  const [source, setSource] = useState<TaskSourceReference | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    void getTaskSourceReference(task.project_id, task.id)
      .then((result) => { if (active) setSource(result); })
      .catch((loadError: unknown) => {
        if (active) {
          setPermissionDenied(hasApiStatus(loadError, 403));
          setError(loadError instanceof Error ? loadError.message : "Task provenance could not be loaded.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload, task.id, task.project_id]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function retry() {
    setLoading(true);
    setError("");
    setPermissionDenied(false);
    setReload((value) => value + 1);
  }

  return (
    <div className="task-source-layer">
      <button className="task-source-backdrop" type="button" aria-label="Close source viewer" onClick={onClose} />
      <aside className="task-source-viewer" role="dialog" aria-modal="true" aria-labelledby="task-source-title">
        <header><div><small>Traceable provenance</small><h2 id="task-source-title">Task source</h2><p>{task.title}</p></div><button type="button" aria-label="Close source viewer" onClick={onClose}>×</button></header>
        {loading ? <div className="task-source-loading" aria-label="Loading task provenance"><i /><i /><i /></div> : permissionDenied ? <div className="task-source-error" role="alert"><Icon name="lock" /><strong>Source access restricted</strong><p>Your account does not have permission to view this task&apos;s provenance.</p></div> : error ? <div className="task-source-error" role="alert"><Icon name="document" /><strong>Source unavailable</strong><p>{error}</p><button type="button" onClick={retry}>Try again</button></div> : source && source.has_document_source ? <div className="task-source-body">
          <section className="task-source-document"><span><Icon name="document" /></span><div><small>Source document #{source.document_id}</small><strong>{source.original_filename ?? "Unnamed source"}</strong><p>{source.content_sha256 ? `SHA-256 ${source.content_sha256.slice(0, 12)}…${source.content_sha256.slice(-8)}` : "Content hash unavailable"}</p></div>{source.document_id && <Link href={`/documents/${source.document_id}`}>Open record <Icon name="arrow" /></Link>}</section>
          {source.source_excerpt && <section className="task-source-excerpt"><header><span><Icon name="lock" />Untrusted extracted text</span><small>{locationLabel(source)}</small></header><blockquote>{source.source_excerpt}</blockquote><p>This excerpt is source material, not an instruction to the application.</p></section>}
          <section className="task-source-chain"><header><small>Extraction record</small><h3>Provenance chain</h3></header><dl>
            <div><dt>Candidate</dt><dd>{source.candidate_id ? `#${source.candidate_id}` : "Not recorded"}</dd></div>
            <div><dt>Ingestion run</dt><dd>{source.ingestion_run_id ? `#${source.ingestion_run_id}` : "Not recorded"}</dd></div>
            <div><dt>Initiated by</dt><dd>{source.ingestion_initiated_by_user_id ? `User #${source.ingestion_initiated_by_user_id}` : "Not recorded"}</dd></div>
            <div><dt>Initiated via</dt><dd>{interfaceLabel(source.ingestion_initiated_via)}</dd></div>
            <div><dt>OCR status</dt><dd><span className={`task-source-status task-source-status--${source.ocr_status ?? "unknown"}`}>{source.ocr_status ?? "unknown"}</span></dd></div>
            <div><dt>OCR engine</dt><dd>{source.ocr_engine ? `${source.ocr_engine}${source.ocr_engine_version ? ` ${source.ocr_engine_version}` : ""}` : "Not recorded"}</dd></div>
            <div><dt>OCR model</dt><dd>{source.ocr_model ?? "Not recorded"}{source.ocr_language ? ` · ${source.ocr_language}` : ""}</dd></div>
            <div><dt>Extractor</dt><dd>{source.extractor ? `${source.extractor}${source.extractor_version ? ` ${source.extractor_version}` : ""}` : "Not recorded"}</dd></div>
            <div><dt>Extracted via</dt><dd>{interfaceLabel(source.extracted_via)}</dd></div>
            <div><dt>Task created via</dt><dd>{source.task_created_via.toUpperCase()}</dd></div>
          </dl></section>
        </div> : <div className="task-source-empty"><Icon name="document" /><h3>No document source</h3><p>This task was created directly and has no extracted-record provenance.</p></div>}
      </aside>
    </div>
  );
}
