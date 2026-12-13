import { describe, expect, it } from "vitest";
import { parseClientEnv, resolveSupabaseConfig } from "@/app/config/env";

describe("parseClientEnv and resolveSupabaseConfig", () => {
  it("applies default values when optional variables are omitted", () => {
    const parsed = parseClientEnv({});
    expect(parsed.VITE_APP_NAME).toBe("CyberNexus");
    expect(parsed.VITE_APP_ENV).toBe("development");
    expect(parsed.VITE_APP_VERSION).toBe("0.1.0");
    expect(parsed.VITE_SUPABASE_URL).toBeUndefined();
    expect(parsed.VITE_SUPABASE_PUBLISHABLE_KEY).toBeUndefined();
    expect(resolveSupabaseConfig(parsed)).toBeNull();
  });

  it("treats empty optional Supabase variables as undefined", () => {
    const parsed = parseClientEnv({
      VITE_APP_NAME: "CyberNexus",
      VITE_APP_ENV: "preview",
      VITE_APP_VERSION: "0.1.0",
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_PUBLISHABLE_KEY: "",
    });
    expect(parsed.VITE_APP_ENV).toBe("preview");
    expect(parsed.VITE_SUPABASE_URL).toBeUndefined();
    expect(parsed.VITE_SUPABASE_PUBLISHABLE_KEY).toBeUndefined();
    expect(resolveSupabaseConfig(parsed)).toBeNull();
  });

  it("resolves Supabase config when URL and publishable key are set", () => {
    const parsed = parseClientEnv({
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_placeholder",
    });
    expect(resolveSupabaseConfig(parsed)).toEqual({
      url: "http://127.0.0.1:54321",
      publishableKey: "sb_publishable_local_placeholder",
    });
  });

  it("returns null when only one Supabase variable is provided", () => {
    const parsed = parseClientEnv({
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
    });
    expect(resolveSupabaseConfig(parsed)).toBeNull();
  });

  it("rejects invalid environment values", () => {
    expect(() =>
      parseClientEnv({
        VITE_APP_ENV: "invalid-env",
      })
    ).toThrow(/Invalid client environment configuration/);
  });

  it("rejects malformed Supabase URL when provided", () => {
    expect(() =>
      parseClientEnv({
        VITE_SUPABASE_URL: "not-a-url",
      })
    ).toThrow(/Invalid client environment configuration/);
  });
});
