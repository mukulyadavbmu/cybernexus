import { z } from "zod";

const optionalEnvString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

/**
 * Schema for validating public client-side environment variables.
 * Never add server-only secrets, service_role keys, or AI API keys to VITE_ variables.
 */
export const clientEnvSchema = z.object({
  VITE_APP_NAME: z.string().trim().min(1).default("CyberNexus"),
  VITE_APP_ENV: z.enum(["development", "preview", "production", "test"]).default("development"),
  VITE_APP_VERSION: z.string().trim().min(1).default("0.1.0"),
  VITE_SUPABASE_URL: z
    .string()
    .trim()
    .pipe(z.url())
    .optional()
    .or(z.literal("").transform(() => undefined)),
  VITE_SUPABASE_PUBLISHABLE_KEY: optionalEnvString,
  VITE_SUPABASE_ANON_KEY: optionalEnvString,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

export interface SupabaseClientConfig {
  url: string;
  publishableKey: string;
}
