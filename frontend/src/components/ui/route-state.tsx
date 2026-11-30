import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";

type RouteStateProps = Readonly<{ eyebrow: string; title: string; description: string; href: string; action: string; icon?: IconName; reference?: string }>;

export function RouteState({ eyebrow, title, description, href, action, icon = "layers", reference }: RouteStateProps) {
  return <main className="route-state" id="main-content"><section role="status"><span className="route-state__icon"><Icon name={icon} /></span><small>{eyebrow}</small><h1>{title}</h1><p>{description}</p>{reference && <code>Reference: {reference}</code>}<Link href={href}>{action}<Icon name="arrow" /></Link></section></main>;
}

export function PermissionDeniedState({ module, href = "/dashboard" }: Readonly<{ module: string; href?: string }>) {
  return <RouteState eyebrow="Permission required" title={`${module} access is restricted`} description="Your signed-in account does not have permission to view this workspace area. Ask the workspace owner for access, or return to an area available to you." href={href} action="Return to workspace" icon="lock" />;
}

export function PermissionDeniedNotice({ module }: Readonly<{ module: string }>) {
  return <section className="permission-notice" role="alert"><Icon name="lock" /><div><strong>{module} access is restricted</strong><p>Your account does not have permission to use this workspace feature.</p></div></section>;
}
