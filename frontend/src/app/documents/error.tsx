"use client";
import { RouteError } from "@/components/ui/route-error";
export default function DocumentsError(props: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) { return <RouteError {...props} module="Documents and ingestion" />; }
