import type { Session, User } from "@supabase/supabase-js";
import type { AppRoleKey, ProfileRow } from "@/lib/supabase";

export type AuthStatus = "loading" | "anonymous" | "authenticated";

export interface AccountContextData {
  profile: ProfileRow | null;
  roles: AppRoleKey[];
}

export interface RegisterResult {
  email: string;
  needsEmailVerification: boolean;
}

export interface AuthContextValue {
  status: AuthStatus;
  isConfigured: boolean;
  user: User | null;
  session: Session | null;
  profile: ProfileRow | null;
  roles: readonly AppRoleKey[];
  error: string | null;
  hasRole: (role: AppRoleKey) => boolean;
  signOut: () => Promise<void>;
  refreshAccount: () => Promise<void>;
}
