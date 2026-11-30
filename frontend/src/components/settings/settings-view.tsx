"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { PasswordField } from "@/components/auth/password-field";
import { passwordGuidance, passwordScore } from "@/components/auth/password-strength";
import { Icon } from "@/components/ui/icon";
import { PermissionDeniedState } from "@/components/ui/route-state";
import { useServerState } from "@/hooks/use-server-state";
import { hasApiStatus } from "@/services/api-client";
import {
  changePassword,
  getSettings,
  revokeMCPGrant,
  updateAccountSettings,
  type SettingsOverview,
} from "@/services/settings-api";

function readableScope(scope: string): string {
  return scope.replaceAll(":", " · ").replaceAll("_", " ");
}

export function SettingsView() {
  const { data: settings, error: settingsError, loading, reload, setData: setSettings } = useServerState<SettingsOverview>(getSettings);
  const [actionError, setActionError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<"account" | "password" | string | null>(null);
  const router = useRouter();

  const permissionDenied = hasApiStatus(settingsError, 403);
  const loadError = actionError || (settingsError instanceof Error ? settingsError.message : settingsError ? "Settings could not be loaded." : "");

  function load() {
    setActionError("");
    reload();
  }

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("account");
    setAccountNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const account = await updateAccountSettings({
        full_name: String(form.get("full_name")),
        workspace_name: String(form.get("workspace_name")),
      });
      setSettings((current) => current && { ...current, account });
      setAccountNotice("Account and workspace settings saved.");
      router.refresh();
    } catch (error) {
      setAccountNotice(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally {
      setPending(null);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("password");
    setPasswordNotice("");
    const form = new FormData(event.currentTarget);
    if (password !== String(form.get("password_confirmation"))) {
      setPasswordNotice("The new passwords do not match.");
      setPending(null);
      return;
    }
    try {
      await changePassword({
        current_password: String(form.get("current_password")),
        new_password: password,
      });
      router.push("/login?password_changed=1");
      router.refresh();
    } catch (error) {
      setPasswordNotice(error instanceof Error ? error.message : "Password could not be changed.");
      setPending(null);
    }
  }

  async function revoke(grantId: string, clientName: string) {
    if (!window.confirm(`Revoke ${clientName}? It will immediately lose access to this workspace.`)) return;
    setPending(grantId);
    try {
      await revokeMCPGrant(grantId);
      setSettings((current) => current && {
        ...current,
        grants: current.grants.map((grant) => grant.id === grantId ? { ...grant, revoked_at: new Date().toISOString() } : grant),
      });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The MCP connection could not be revoked.");
    } finally {
      setPending(null);
    }
  }

  if (loading) return <main className="settings-page settings-page--loading" aria-label="Loading settings"><header /><section /><section /></main>;
  if (permissionDenied) return <PermissionDeniedState module="Account settings" />;
  if (loadError && !settings) return <main className="settings-page"><div className="settings-failure"><Icon name="lock" /><h1>Settings unavailable</h1><p>{loadError}</p><button type="button" onClick={load}>Try again</button></div></main>;
  if (!settings) return null;

  const activeGrants = settings.grants.filter((grant) => grant.revoked_at === null);
  const strength = passwordScore(password);

  return <main className="settings-page">
    <header className="settings-heading">
      <div><span className="eyebrow">Account control</span><h1>Settings</h1><p>Manage your account, single workspace, security, and connected MCP clients.</p></div>
      <span><Icon name="lock" /> Signed-in settings</span>
    </header>
    {loadError && <p className="settings-banner" role="alert">{loadError}</p>}

    <nav className="settings-tabs" aria-label="Settings sections">
      <a href="#account">Account</a><a href="#workspace">Workspace</a><a href="#integrations">Integrations</a><a href="#security">Security</a>
    </nav>

    <section className="settings-section" id="account">
      <header><span><Icon name="users" /></span><div><small>Profile</small><h2>Account settings</h2><p>Your email is your sign-in identity and cannot be changed here.</p></div></header>
      <form className="settings-form" onSubmit={saveAccount}>
        <label>Full name<input name="full_name" defaultValue={settings.account.full_name} minLength={2} maxLength={200} required /></label>
        <label>Email<input value={settings.account.email} type="email" disabled readOnly /></label>
        <label className="settings-form__wide">Workspace name<input name="workspace_name" defaultValue={settings.account.workspace_name} minLength={2} maxLength={200} required /></label>
        <footer><span role="status">{accountNotice}</span><button type="submit" disabled={pending !== null}>{pending === "account" ? "Saving…" : "Save changes"}</button></footer>
      </form>
    </section>

    <section className="settings-section" id="workspace">
      <header><span><Icon name="layers" /></span><div><small>Workspace</small><h2>Your workspace</h2><p>Each ProjectBridge account belongs to exactly one workspace.</p></div></header>
      <div className="single-workspace"><span>{settings.account.workspace_name.slice(0, 2).toUpperCase()}</span><div><small>Current workspace</small><strong>{settings.account.workspace_name}</strong><code>Workspace #{settings.account.workspace_id}</code></div><em>Only workspace</em></div>
    </section>

    <section className="settings-section" id="integrations">
      <header><span><Icon name="command" /></span><div><small>MCP access</small><h2>Connected clients</h2><p>Review which assistants can access this workspace and revoke grants you no longer trust.</p></div><b>{activeGrants.length} active</b></header>
      <div className="settings-grants">
        {settings.grants.length === 0 ? <div className="settings-empty"><Icon name="command" /><strong>No MCP connections</strong><p>Connections you authorize will appear here with their exact scopes.</p></div> : settings.grants.map((grant) => <article className={grant.revoked_at ? "is-revoked" : ""} key={grant.id}>
          <span><Icon name="command" /></span>
          <div><small>{grant.revoked_at ? "Revoked" : "Active connection"}</small><h3>{grant.client_name}</h3><p>{grant.resource}</p><div>{grant.scopes.map((scope) => <code key={scope}>{readableScope(scope)}</code>)}</div><time dateTime={grant.created_at}>Connected {new Date(grant.created_at).toLocaleDateString()}</time></div>
          {grant.revoked_at ? <em>Revoked {new Date(grant.revoked_at).toLocaleDateString()}</em> : <button type="button" disabled={pending !== null} onClick={() => void revoke(grant.id, grant.client_name)}>{pending === grant.id ? "Revoking…" : "Revoke access"}</button>}
        </article>)}
      </div>
    </section>

    <section className="settings-section" id="security">
      <header><span><Icon name="lock" /></span><div><small>Security</small><h2>Change password</h2><p>Changing your password signs out every web session, including this one.</p></div></header>
      <form className="settings-form settings-form--password" onSubmit={updatePassword}>
        <PasswordField id="current_password" name="current_password" label="Current password" autoComplete="current-password" />
        <PasswordField id="settings_new_password" name="new_password" label="New password" autoComplete="new-password" onChange={setPassword} />
        <div className="password-strength" aria-live="polite"><span aria-hidden="true">{[1, 2, 3].map((step) => <i className={step <= strength ? "active" : ""} key={step} />)}</span><small>{passwordGuidance(strength)}</small></div>
        <PasswordField id="settings_password_confirmation" name="password_confirmation" label="Confirm new password" autoComplete="new-password" />
        <footer><span role="alert">{passwordNotice}</span><div><Link href="/forgot-password">Forgot current password?</Link><button type="submit" disabled={pending !== null}>{pending === "password" ? "Updating…" : "Change password"}</button></div></footer>
      </form>
    </section>
  </main>;
}
