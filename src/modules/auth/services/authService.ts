import {
  fetchProfileByUserId,
  fetchRolesByUserId,
  getSupabaseClient,
  SupabaseConfigurationError,
  type TypedSupabaseClient,
} from "@/lib/supabase";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "@/modules/auth/schemas/auth.schemas";
import type { AccountContextData, RegisterResult } from "@/modules/auth/types/auth.types";
import { ROUTES } from "@/shared/constants/navigation";

function getAppOrigin(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return "http://127.0.0.1:5173";
}

function mapLoginErrorMessage(rawMessage: string): string {
  const normalized = rawMessage.toLowerCase();
  if (normalized.includes("invalid login credentials")) {
    return "Invalid email or password.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Verify your email address using the link sent to your inbox before signing in.";
  }
  if (normalized.includes("rate limit")) {
    return "Too many authentication attempts. Please wait briefly and try again.";
  }
  return rawMessage || "Unable to sign in. Please try again.";
}

/**
 * Validates post-login redirect targets to prevent open-redirect vulnerabilities.
 */
export function resolveSafeRedirectPath(
  candidate: string | null | undefined,
  fallback: string = ROUTES.HOME
): string {
  if (!candidate) {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }

  return trimmed;
}

export interface AuthService {
  register: (input: RegisterInput) => Promise<RegisterResult>;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (input: ForgotPasswordInput) => Promise<void>;
  updatePassword: (input: ResetPasswordInput) => Promise<void>;
  hasActiveSession: () => Promise<boolean>;
  loadAccountContext: (userId: string) => Promise<AccountContextData>;
}

/**
 * Creates an AuthService bound to the provided Supabase client accessor.
 */
export function createAuthService(
  getClient: () => TypedSupabaseClient | null = getSupabaseClient
): AuthService {
  const requireClient = (): TypedSupabaseClient => {
    const client = getClient();
    if (!client) {
      throw new SupabaseConfigurationError();
    }
    return client;
  };

  return {
    async register(input: RegisterInput): Promise<RegisterResult> {
      const client = requireClient();
      const emailRedirectTo = `${getAppOrigin()}${ROUTES.LOGIN}`;

      const { data, error } = await client.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            display_name: input.displayName,
          },
          emailRedirectTo,
        },
      });

      if (error) {
        throw new Error(error.message || "Unable to register account.");
      }

      return {
        email: data.user?.email ?? input.email,
        needsEmailVerification: data.session === null,
      };
    },

    async login(input: LoginInput): Promise<void> {
      const client = requireClient();
      const { error } = await client.auth.signInWithPassword({
        email: input.email,
        password: input.password,
      });

      if (error) {
        throw new Error(mapLoginErrorMessage(error.message));
      }
    },

    async logout(): Promise<void> {
      const client = getClient();
      if (!client) {
        return;
      }

      const { error } = await client.auth.signOut();
      if (error) {
        throw new Error(error.message || "Unable to sign out.");
      }
    },

    async requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
      const client = requireClient();
      const redirectTo = `${getAppOrigin()}${ROUTES.RESET_PASSWORD}`;

      const { error } = await client.auth.resetPasswordForEmail(input.email, {
        redirectTo,
      });

      if (error) {
        if (error.message.toLowerCase().includes("rate limit")) {
          throw new Error("Too many password reset requests. Please wait briefly and try again.");
        }
        throw new Error("Unable to process password reset request. Please try again.");
      }
    },

    async updatePassword(input: ResetPasswordInput): Promise<void> {
      const client = requireClient();
      const { data: sessionData, error: sessionError } = await client.auth.getSession();

      if (sessionError || !sessionData.session) {
        throw new Error(
          "Your password recovery link is missing, invalid, or expired. Request a new reset link."
        );
      }

      const { error } = await client.auth.updateUser({
        password: input.password,
      });

      if (error) {
        throw new Error(error.message || "Unable to update password.");
      }
    },

    async hasActiveSession(): Promise<boolean> {
      const client = getClient();
      if (!client) {
        return false;
      }

      const { data, error } = await client.auth.getSession();
      return !error && data.session !== null;
    },

    async loadAccountContext(userId: string): Promise<AccountContextData> {
      const client = requireClient();
      const [profile, roles] = await Promise.all([
        fetchProfileByUserId(client, userId),
        fetchRolesByUserId(client, userId),
      ]);

      return { profile, roles };
    },
  };
}

export const authService: AuthService = createAuthService();
