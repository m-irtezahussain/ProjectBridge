import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Sign in — ProjectBridge",
  description: "Sign in to your ProjectBridge workspace.",
};

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Workspace access"
      title="Sign in to ProjectBridge"
      description="Continue with the same project context, permissions, and source history your team and assistants share."
    >
      <AuthForm mode="login" />
    </AuthShell>
  );
}

