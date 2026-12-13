import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/app/config/env";
import type { Database } from "@/lib/supabase/database.types";
import type { SupabaseClientConfig } from "@/shared/schemas/env";

export type TypedSupabaseClient = SupabaseClient<Database>;

export class SupabaseConfigurationError extends Error {
  public constructor(
    message = "Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your local environment."
  ) {
    super(message);
    this.name = "SupabaseConfigurationError";
  }
}

let cachedClient: TypedSupabaseClient | null = null;
let cachedConfigKey: string | null = null;

/**
 * Creates a typed Supabase browser client using official session management.
 */
export function createSupabaseBrowserClient(config: SupabaseClientConfig): TypedSupabaseClient {
  return createClient<Database>(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/**
 * Returns the shared singleton Supabase client when configured, or null if env vars are absent.
 */
export function getSupabaseClient(): TypedSupabaseClient | null {
  if (!supabaseConfig) {
    return null;
  }

  const configKey = `${supabaseConfig.url}::${supabaseConfig.publishableKey}`;
  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = createSupabaseBrowserClient(supabaseConfig);
    cachedConfigKey = configKey;
  }

  return cachedClient;
}

/**
 * Returns whether Supabase client environment variables are configured.
 */
export function isSupabaseConfigured(): boolean {
  return supabaseConfig !== null;
}

/**
 * Returns the configured Supabase client or throws a clear configuration error.
 */
export function requireSupabaseClient(): TypedSupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new SupabaseConfigurationError();
  }
  return client;
}
