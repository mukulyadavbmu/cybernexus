import { useContext } from "react";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";

/**
 * Accesses the current authentication state, profile, roles, and session actions.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
