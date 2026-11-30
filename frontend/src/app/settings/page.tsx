import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardFrame } from "@/components/dashboard/dashboard-frame";
import { SettingsView } from "@/components/settings/settings-view";
import { getSessionStatus } from "@/services/server-auth";

export const metadata: Metadata = {
  title: "Settings — ProjectBridge",
  description: "Manage your ProjectBridge account, workspace, security, and MCP connections.",
};

export default async function SettingsPage() {
  const session = await getSessionStatus();
  if (!session.authenticated) redirect("/login");
  if (!session.has_business) redirect("/business/register");

  return <DashboardFrame userName={session.full_name ?? "ProjectBridge user"} userEmail={session.email ?? ""} workspaceName={session.business_name ?? "Workspace"}>
    <SettingsView />
  </DashboardFrame>;
}
