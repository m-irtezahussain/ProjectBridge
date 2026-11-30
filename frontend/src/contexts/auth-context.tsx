"use client";

import { createContext, use, useMemo, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { logout } from "@/services/auth-api";

export type AuthIdentity = Readonly<{
  fullName: string;
  email: string;
}>;

type AuthContextValue = Readonly<{
  identity: AuthIdentity;
  signOut: () => void;
  signingOut: boolean;
}>;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children, identity }: Readonly<{ children: ReactNode; identity: AuthIdentity }>) {
  const router = useRouter();
  const [signingOut, startSignOut] = useTransition();
  const value = useMemo<AuthContextValue>(() => ({
    identity,
    signingOut,
    signOut() {
      startSignOut(async () => {
        const result = await logout();
        router.replace(result.next);
        router.refresh();
      });
    },
  }), [identity, router, signingOut]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
