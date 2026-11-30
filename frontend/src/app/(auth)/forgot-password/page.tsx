import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordRecoveryForm } from "@/components/auth/password-recovery-form";

export default function ForgotPasswordPage() {
  return <AuthShell eyebrow="Account recovery" title="Reset your password" description="Enter your account email. For security, we show the same confirmation whether or not an account exists.">
    <PasswordRecoveryForm mode="request" />
  </AuthShell>;
}
