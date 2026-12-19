import { createContext, useContext, type ReactNode } from "react";
import { useCrmIdentity } from "./use-crm-identity";

const nkAccountId = "16a4f554-2fa1-4f01-9302-f189b4d3f497";
const originalName = (name: string) => name;
const nkViewName = (name: string) =>
  /^nuzhat(?:\s+(?:k\.?|khan))?$/i.test(name.trim()) ? "NK" : name;

const CrmDisplayNameContext = createContext(originalName);

export function CrmDisplayNameProvider({ children }: { children: ReactNode }) {
  const { member } = useCrmIdentity();
  return (
    <CrmDisplayNameContext.Provider value={member?.id === nkAccountId ? nkViewName : originalName}>
      {children}
    </CrmDisplayNameContext.Provider>
  );
}

export function useCrmDisplayName() {
  return useContext(CrmDisplayNameContext);
}

export function CrmName({ name }: { name: string | null | undefined }) {
  return useCrmDisplayName()(name ?? "");
}
