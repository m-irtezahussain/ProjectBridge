"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { PasswordField } from "@/components/auth/password-field";
import { passwordGuidance, passwordScore } from "@/components/auth/password-strength";
import { Icon } from "@/components/ui/icon";
import { confirmPasswordReset, requestPasswordReset } from "@/services/auth-api";

type PasswordRecoveryFormProps = Readonly<{
  mode: "request" | "confirm";
  token?: string;
}>;

export function PasswordRecoveryForm({ mode, token = "" }: PasswordRecoveryFormProps) {
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const strength = passwordScore(password);

  useEffect(() => {
    if (mode === "confirm" && token) {
      window.history.replaceState(null, "", "/reset-password");
    }
  }, [mode, token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      if (mode === "request") {
        await requestPasswordReset(String(form.get("email")));
        setSent(true);
      } else {
        const confirmation = String(form.get("password_confirmation"));
        if (!token) throw new Error("This password reset link is missing its token.");
        if (password !== confirmation) throw new Error("The passwords do not match.");
        await confirmPasswordReset(token, password);
        router.push("/login?password_reset=1");
        router.refresh();
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "We could not complete that request.");
    } finally {
      setPending(false);
    }
  }

  if (mode === "request" && sent) {
    return <div className="auth-form recovery-success" role="status">
      <Icon name="check" />
      <h2>Check your email</h2>
      <p>If an account exists for that address, we sent a link that expires in 30 minutes.</p>
      <Link className="auth-submit" href="/login">Return to sign in <Icon name="arrow" /></Link>
    </div>;
  }

  return <form className="auth-form" onSubmit={submit}>
    {mode === "request" ? <div className="form-field">
      <label htmlFor="email">Work email</label>
      <input id="email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
    </div> : <>
      <PasswordField id="new_password" name="new_password" label="New password" autoComplete="new-password" onChange={setPassword} />
      <div className="password-strength" aria-live="polite">
        <span aria-hidden="true">{[1, 2, 3].map((step) => <i className={step <= strength ? "active" : ""} key={step} />)}</span>
        <small>{passwordGuidance(strength)}</small>
      </div>
      <PasswordField id="password_confirmation" name="password_confirmation" label="Confirm new password" autoComplete="new-password" />
    </>}
    <button className="auth-submit" type="submit" disabled={pending}>
      {pending ? "Please wait…" : mode === "request" ? "Send reset link" : "Update password"}<Icon name="arrow" />
    </button>
    {notice && <p className="auth-notice" role="alert"><Icon name="spark" />{notice}</p>}
    <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
  </form>;
}
