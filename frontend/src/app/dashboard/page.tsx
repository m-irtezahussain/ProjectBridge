import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardFrame } from "@/components/dashboard/dashboard-frame";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getSessionStatus } from "@/services/server-auth";

export const metadata: Metadata = {
  title: "Workspace overview — ProjectBridge",
  description: "ProjectBridge workspace health, projects, tasks, and recent activity.",
};

export default async function DashboardPage() {
  const session = await getSessionStatus();
  if (!session.authenticated) {
    redirect("/login");
  }
  if (!session.has_business) {
    redirect("/business/register");
  }

  const firstName = session.full_name?.split(" ")[0] ?? "there";

  return <DashboardFrame userName={session.full_name ?? "ProjectBridge user"} userEmail={session.email ?? ""} workspaceName={session.business_name ?? "Workspace"}><DashboardView firstName={firstName} /></DashboardFrame>;
}
