import { clientEnvSchema, type ClientEnv, type SupabaseClientConfig } from "@/shared/schemas/env";

/**
 * Parses and validates raw environment variables against the public client schema.
 * Throws a descriptive error if required configuration is malformed.
 */
export function parseClientEnv(rawEnv: Record<string, unknown>): ClientEnv {
  const result = clientEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid client environment configuration: ${issues}`);
  }
  return result.data;
}

/**
 * Resolves Supabase client configuration if present, or returns null when unconfigured.
 * Prefers VITE_SUPABASE_PUBLISHABLE_KEY and accepts VITE_SUPABASE_ANON_KEY as fallback.
 */
export function resolveSupabaseConfig(parsedEnv: ClientEnv): SupabaseClientConfig | null {
  const publishableKey =
    parsedEnv.VITE_SUPABASE_PUBLISHABLE_KEY ?? parsedEnv.VITE_SUPABASE_ANON_KEY;

  if (!parsedEnv.VITE_SUPABASE_URL || !publishableKey) {
    return null;
  }

  return {
    url: parsedEnv.VITE_SUPABASE_URL,
    publishableKey,
  };
}

export const env: ClientEnv = parseClientEnv(import.meta.env);

export const supabaseConfig: SupabaseClientConfig | null = resolveSupabaseConfig(env);
