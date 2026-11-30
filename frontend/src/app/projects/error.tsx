"use client";
import { RouteError } from "@/components/ui/route-error";
export default function ProjectsError(props: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) { return <RouteError {...props} module="Projects and tasks" />; }
