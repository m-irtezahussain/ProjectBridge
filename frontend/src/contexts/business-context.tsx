"use client";

import { createContext, use, useMemo, type ReactNode } from "react";

type BusinessContextValue = Readonly<{
  name: string;
  isSingleWorkspace: true;
}>;

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children, name }: Readonly<{ children: ReactNode; name: string }>) {
  const value = useMemo<BusinessContextValue>(() => ({ name, isSingleWorkspace: true }), [name]);
  return <BusinessContext value={value}>{children}</BusinessContext>;
}

export function useBusiness(): BusinessContextValue {
  const context = use(BusinessContext);
  if (!context) throw new Error("useBusiness must be used inside BusinessProvider");
  return context;
}
