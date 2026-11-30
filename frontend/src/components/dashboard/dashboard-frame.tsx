"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogoutButton } from "@/components/auth/logout-button";
import { NotificationsMenu } from "@/components/dashboard/notifications-menu";
import { Brand } from "@/components/landing/brand";
import { Icon } from "@/components/ui/icon";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { BusinessProvider, useBusiness } from "@/contexts/business-context";
import { dashboardNav, dashboardUtilityNav } from "@/data/dashboard";

type DashboardFrameProps = Readonly<{
  children: ReactNode;
  userName: string;
  userEmail: string;
  workspaceName?: string;
}>;

function initialsFor(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function DashboardFrame({ children, userName, userEmail, workspaceName = "Workspace" }: DashboardFrameProps) {
  return <AuthProvider identity={{ fullName: userName, email: userEmail }}><BusinessProvider name={workspaceName}><DashboardFrameContent>{children}</DashboardFrameContent></BusinessProvider></AuthProvider>;
}

function DashboardFrameContent({ children }: Readonly<{ children: ReactNode }>) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const { identity } = useAuth();
  const business = useBusiness();

  return (
    <div className={`dashboard-app${sidebarOpen ? " sidebar-open" : ""}`}>
      <button className="dashboard-scrim" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />
      <aside className="dashboard-sidebar" id="dashboard-navigation">
        <div className="dashboard-sidebar__brand"><Brand /></div>
        <Link className="workspace-switcher" href="/settings#workspace" title="Open workspace settings">
          <span>{initialsFor(business.name)}</span><span><strong>{business.name}</strong><small>{business.isSingleWorkspace ? "Single workspace" : "Workspace"}</small></span><Icon name="chevron" />
        </Link>
        <nav className="dashboard-nav" aria-label="Workspace navigation">
          <small>Workspace</small>
          {dashboardNav.map((item) => (
            <Link
              className={item.href === pathname || pathname.startsWith(`${item.href}/`) ? "active" : ""}
              href={item.href}
              key={item.label}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon name={item.icon} /><span>{item.label}</span>{item.count && <b>{item.count}</b>}
            </Link>
          ))}
        </nav>
        <nav className="dashboard-nav dashboard-nav--utility" aria-label="Account navigation">
          <small>Manage</small>
          {dashboardUtilityNav.map((item) => (
            <Link className={!item.href.includes("#") && pathname === item.href ? "active" : ""} href={item.href} key={item.label} onClick={() => setSidebarOpen(false)}>
              <Icon name={item.icon} /><span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-profile">
          <span>{initialsFor(identity.fullName)}</span>
          <div><strong>{identity.fullName}</strong><small>{identity.email}</small></div>
          <LogoutButton />
        </div>
      </aside>
      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            className="dashboard-menu"
            type="button"
            aria-controls="dashboard-navigation"
            aria-expanded={sidebarOpen}
            aria-label="Open navigation"
            onClick={() => setSidebarOpen(true)}
          ><i /><i /><i /></button>
          <label className="dashboard-search"><Icon name="search" /><input type="search" placeholder="Search projects, tasks, documents…" aria-label="Search workspace" /><kbd>⌘ K</kbd></label>
          <div className="dashboard-topbar__actions">
            <NotificationsMenu />
            <Link className="dashboard-create" href="/projects"><span>+</span> New project</Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
