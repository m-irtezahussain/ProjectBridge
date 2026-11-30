import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuditView } from "@/components/audit/audit-view";
import { DashboardFrame } from "@/components/dashboard/dashboard-frame";
import { getSessionStatus } from "@/services/server-auth";

export const metadata: Metadata = {
  title: "Audit log — ProjectBridge",
  description: "Review tenant-scoped web, MCP, and worker activity in ProjectBridge.",
};

export default async function AuditPage() {
  const session = await getSessionStatus();
  if (!session.authenticated) redirect("/login");
  if (!session.has_business) redirect("/business/register");

  return (
    <DashboardFrame userName={session.full_name ?? "ProjectBridge user"} userEmail={session.email ?? ""} workspaceName={session.business_name ?? "Workspace"}>
      <AuditView />
    </DashboardFrame>
  );
}
