import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordRecoveryForm } from "@/components/auth/password-recovery-form";

export const metadata: Metadata = { referrer: "no-referrer" };

type ResetPasswordPageProps = Readonly<{
  searchParams: Promise<{ token?: string }>;
}>;

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { token = "" } = await searchParams;
  return <AuthShell eyebrow="Account recovery" title="Choose a new password" description="This link can be used once and expires 30 minutes after it was requested.">
    <PasswordRecoveryForm mode="confirm" token={token} />
  </AuthShell>;
}
