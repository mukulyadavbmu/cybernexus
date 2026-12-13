import type { Session, User } from "@supabase/supabase-js";
import { QueryClientContext } from "@tanstack/react-query";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSupabaseClient, type AppRoleKey, type ProfileRow } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import { authService, type AuthService } from "@/modules/auth/services/authService";
import type { AuthContextValue, AuthStatus } from "@/modules/auth/types/auth.types";
import { clearServiceWorkerRuntimeCache } from "@/modules/offline/services/pwaManager";

export interface AuthProviderProps {
  children: ReactNode;
  service?: AuthService;
}

/**
 * Manages authenticated Supabase session state, profile loading, and database-backed roles.
 * Never caches credentials or tokens outside Supabase's official session client.
 */
export function AuthProvider({
  children,
  service = authService,
}: AuthProviderProps): React.JSX.Element {
  const client = getSupabaseClient();
  const isConfigured = client !== null;

  const [status, setStatus] = useState<AuthStatus>(isConfigured ? "loading" : "anonymous");
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<readonly AppRoleKey[]>([]);
  const [error, setError] = useState<string | null>(null);

  const syncCounterRef = useRef(0);
  const previousUserIdRef = useRef<string | null>(null);
  const queryClient = useContext(QueryClientContext);

  const syncSession = useCallback(
    async (nextSession: Session | null) => {
      const syncId = ++syncCounterRef.current;

      if (!nextSession?.user) {
        if (previousUserIdRef.current !== null) {
          previousUserIdRef.current = null;
          queryClient?.clear();
          clearServiceWorkerRuntimeCache();
        }
        setSession(null);
        setUser(null);
        setProfile(null);
        setRoles([]);
        setError(null);
        setStatus("anonymous");
        return;
      }

      if (previousUserIdRef.current !== null && previousUserIdRef.current !== nextSession.user.id) {
        // Account changed without explicit signOut: clear previous user's in-memory query caches
        queryClient?.clear();
        clearServiceWorkerRuntimeCache();
      }
      previousUserIdRef.current = nextSession.user.id;

      setStatus("loading");
      setSession(nextSession);
      setUser(nextSession.user);
      setError(null);

      try {
        const account = await service.loadAccountContext(nextSession.user.id);
        if (syncCounterRef.current !== syncId) {
          return;
        }
        setProfile(account.profile);
        setRoles(account.roles);
        setStatus("authenticated");
      } catch (err) {
        if (syncCounterRef.current !== syncId) {
          return;
        }
        setProfile(null);
        setRoles([]);
        setError(err instanceof Error ? err.message : "Failed to load account permissions.");
        setStatus("authenticated");
      }
    },
    [service, queryClient]
  );

  useEffect(() => {
    if (!client) {
      return;
    }

    let active = true;

    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) {
        return;
      }
      if (sessionError) {
        setError(sessionError.message);
        setStatus("anonymous");
        return;
      }
      void syncSession(data.session);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return;
      }
      void syncSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client, syncSession]);

  const signOut = useCallback(async () => {
    await service.logout();
    syncCounterRef.current += 1;
    previousUserIdRef.current = null;
    queryClient?.clear();
    clearServiceWorkerRuntimeCache();
    setSession(null);
    setUser(null);
    setProfile(null);
    setRoles([]);
    setError(null);
    setStatus("anonymous");
  }, [queryClient, service]);

  const refreshAccount = useCallback(async () => {
    await syncSession(session);
  }, [session, syncSession]);

  const hasRole = useCallback((role: AppRoleKey): boolean => roles.includes(role), [roles]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isConfigured,
      user,
      session,
      profile,
      roles,
      error,
      hasRole,
      signOut,
      refreshAccount,
    }),
    [status, isConfigured, user, session, profile, roles, error, hasRole, signOut, refreshAccount]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
