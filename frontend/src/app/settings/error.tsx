"use client";
import { RouteError } from "@/components/ui/route-error";
export default function SettingsError(props: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) { return <RouteError {...props} module="Account settings" />; }
