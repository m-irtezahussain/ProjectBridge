import { apiRequest } from "./api-client";
import type { ActionOrigin } from "./documents-api";

export type AccountSettings = Readonly<{
  user_id: number;
  full_name: string;
  email: string;
  workspace_id: number;
  workspace_name: string;
}>;

export type MCPGrantSettings = Readonly<{
  id: string;
  client_id: string;
  client_name: string;
  resource: string;
  scopes: readonly string[];
  created_at: string;
  revoked_at: string | null;
}>;

export type SettingsNotification = Readonly<{
  id: number;
  action: string;
  outcome: string;
  interface: ActionOrigin;
  target_type: string;
  target_id: number | null;
  occurred_at: string;
}>;

export type SettingsOverview = Readonly<{
  account: AccountSettings;
  grants: readonly MCPGrantSettings[];
  notifications: readonly SettingsNotification[];
}>;

export function getSettings(): Promise<SettingsOverview> {
  return apiRequest<SettingsOverview>("/api/v1/settings");
}

export function updateAccountSettings(payload: Readonly<{
  full_name?: string;
  workspace_name?: string;
}>): Promise<AccountSettings> {
  return apiRequest<AccountSettings>("/api/v1/settings/account", {
    method: "PATCH",
    json: payload,
  });
}

export function changePassword(payload: Readonly<{
  current_password: string;
  new_password: string;
}>): Promise<void> {
  return apiRequest<void>("/api/v1/settings/password", {
    method: "POST",
    json: payload,
  });
}

export function revokeMCPGrant(grantId: string): Promise<Readonly<{
  grant_id: string;
  revoked: boolean;
}>> {
  return apiRequest(`/api/v1/settings/mcp-grants/${encodeURIComponent(grantId)}`, {
    method: "DELETE",
  });
}

export async function listSettingsNotifications(limit = 8): Promise<readonly SettingsNotification[]> {
  const result = await apiRequest<Readonly<{ notifications: readonly SettingsNotification[] }>>(
    `/api/v1/settings/notifications?limit=${limit}`,
  );
  return result.notifications;
}
