"use client";

import { useRef, useState } from "react";

import { validateDocumentFile } from "@/components/documents/document-data";
import {
  finalizeDocumentUpload,
  initiateDocumentUpload,
  type DocumentSummary,
  uploadDocumentFile,
} from "@/services/documents-api";

export type UploadPhase = "ready" | "initiating" | "uploading" | "finalizing";

export function useDocumentUpload(onUploaded: (document: DocumentSummary) => void) {
  const idempotencyKey = useRef(crypto.randomUUID());
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("ready");
  const [error, setError] = useState("");
  const busy = phase !== "ready";

  function selectFile(nextFile: File | undefined) {
    if (!nextFile) return;
    const validationError = validateDocumentFile(nextFile);
    setError(validationError ?? "");
    setFile(validationError ? null : nextFile);
    if (!validationError) idempotencyKey.current = crypto.randomUUID();
  }

  async function upload(projectId: number | null) {
    if (!file || busy) return;
    setError("");
    try {
      setPhase("initiating");
      const target = await initiateDocumentUpload({
        filename: file.name,
        mime_type: file.type as "application/pdf" | "image/jpeg" | "image/png",
        size_bytes: file.size,
        project_id: projectId,
        idempotency_key: idempotencyKey.current,
      });
      setPhase("uploading");
      await uploadDocumentFile(target.upload, file);
      setPhase("finalizing");
      const finalized = await finalizeDocumentUpload(target.document.id);
      onUploaded(finalized.document);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The document could not be uploaded.");
      setPhase("ready");
    }
  }

  return { busy, error, file, phase, selectFile, upload } as const;
}
