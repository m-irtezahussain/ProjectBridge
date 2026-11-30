"use client";
import { Icon } from "@/components/ui/icon";

export function RouteError({ error, reset, module }: Readonly<{ error: Error & { digest?: string }; reset: () => void; module: string }>) {
  return <main className="route-state" id="main-content"><section role="alert"><span className="route-state__icon"><Icon name="document" /></span><small>{module} error</small><h1>This area could not be loaded</h1><p>Your work is still safe. Try loading this area again, or return to the dashboard if the problem continues.</p>{error.digest && <code>Reference: {error.digest}</code>}<button type="button" onClick={reset}>Try again<Icon name="arrow" /></button></section></main>;
}
