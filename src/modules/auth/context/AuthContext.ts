import { createContext } from "react";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";

export const AuthContext = createContext<AuthContextValue | null>(null);
