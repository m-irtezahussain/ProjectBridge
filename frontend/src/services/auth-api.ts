import type { NavigationResponse } from "@/types/auth";
import { apiRequest } from "./api-client";

function authRequest(path: string, payload?: Record<string, string>, refresh = false): Promise<NavigationResponse> {
  return apiRequest<NavigationResponse>(path, { method: "POST", json: payload, refresh });
}

export function signup(input: {
  full_name: string;
  email: string;
  password: string;
}): Promise<NavigationResponse> {
  return authRequest("/api/v1/auth/signup", input);
}

export function login(input: {
  email: string;
  password: string;
}): Promise<NavigationResponse> {
  return authRequest("/api/v1/auth/login", input);
}

export function registerBusiness(name: string): Promise<NavigationResponse> {
  return authRequest("/api/v1/businesses/register", { name }, true);
}

export function logout(): Promise<NavigationResponse> {
  return authRequest("/api/v1/auth/logout", undefined, true);
}

export function requestPasswordReset(email: string): Promise<NavigationResponse> {
  return authRequest("/api/v1/auth/password-reset/request", { email });
}

export function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<NavigationResponse> {
  return authRequest(
    "/api/v1/auth/password-reset/confirm",
    { token, new_password: newPassword },
  );
}
