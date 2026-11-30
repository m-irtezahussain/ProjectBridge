"use client";

import { useAuth } from "@/contexts/auth-context";

export function LogoutButton() {
  const { signOut, signingOut } = useAuth();
  return <button className="dashboard-logout" type="button" disabled={signingOut} onClick={signOut}>{signingOut ? "Signing out…" : "Sign out"}</button>;
}
