import { describe, expect, it, vi } from "vitest";
import { SupabaseConfigurationError, type TypedSupabaseClient } from "@/lib/supabase";
import { createAuthService, resolveSafeRedirectPath } from "@/modules/auth/services/authService";

function createMockClient() {
  const auth = {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    getSession: vi.fn(),
    updateUser: vi.fn(),
  };

  const maybeSingle = vi.fn();
  const eqProfiles = vi.fn(() => ({ maybeSingle }));
  const selectProfiles = vi.fn(() => ({ eq: eqProfiles }));

  const eqRoles = vi.fn();
  const selectRoles = vi.fn(() => ({ eq: eqRoles }));

  const from = vi.fn((table: string) => {
    if (table === "profiles") {
      return { select: selectProfiles };
    }
    return { select: selectRoles };
  });

  return {
    client: { auth, from } as unknown as TypedSupabaseClient,
    auth,
    maybeSingle,
    eqRoles,
  };
}

describe("resolveSafeRedirectPath", () => {
  it("allows internal relative paths", () => {
    expect(resolveSafeRedirectPath("/learning")).toBe("/learning");
    expect(resolveSafeRedirectPath("/admin?tab=overview")).toBe("/admin?tab=overview");
  });

  it("blocks external, protocol-relative, and backslash open-redirect targets", () => {
    expect(resolveSafeRedirectPath("https://evil.example/phish")).toBe("/");
    expect(resolveSafeRedirectPath("//evil.example")).toBe("/");
    expect(resolveSafeRedirectPath("/\\evil.example")).toBe("/");
    expect(resolveSafeRedirectPath(null, "/explore")).toBe("/explore");
  });
});

describe("createAuthService", () => {
  it("throws SupabaseConfigurationError when Supabase client is missing", async () => {
    const service = createAuthService(() => null);

    await expect(
      service.login({ email: "user@example.com", password: "Password123!" })
    ).rejects.toBeInstanceOf(SupabaseConfigurationError);

    await expect(service.logout()).resolves.toBeUndefined();
    await expect(service.hasActiveSession()).resolves.toBe(false);
  });

  it("handles registration with and without email verification", async () => {
    const mock = createMockClient();
    const service = createAuthService(() => mock.client);

    mock.auth.signUp.mockResolvedValueOnce({
      data: { user: { email: "new@example.com" }, session: null },
      error: null,
    });

    const result = await service.register({
      displayName: "New Learner",
      email: "new@example.com",
      password: "Password123!",
      confirmPassword: "Password123!",
    });

    expect(result).toEqual({ email: "new@example.com", needsEmailVerification: true });
    expect(mock.auth.signUp).toHaveBeenCalledTimes(1);
  });

  it("maps invalid credentials login error safely", async () => {
    const mock = createMockClient();
    const service = createAuthService(() => mock.client);

    mock.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    await expect(service.login({ email: "user@example.com", password: "wrong" })).rejects.toThrow(
      "Invalid email or password."
    );
  });

  it("rejects password update when recovery session is missing", async () => {
    const mock = createMockClient();
    const service = createAuthService(() => mock.client);

    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    await expect(
      service.updatePassword({ password: "NewPassword123!", confirmPassword: "NewPassword123!" })
    ).rejects.toThrow(/recovery link is missing, invalid, or expired/i);
  });

  it("updates password when recovery session is active", async () => {
    const mock = createMockClient();
    const service = createAuthService(() => mock.client);

    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: { access_token: "session-token" } },
      error: null,
    });
    mock.auth.updateUser.mockResolvedValueOnce({ data: { user: {} }, error: null });

    await expect(
      service.updatePassword({ password: "NewPassword123!", confirmPassword: "NewPassword123!" })
    ).resolves.toBeUndefined();
    expect(mock.auth.updateUser).toHaveBeenCalledWith({ password: "NewPassword123!" });
  });

  it("loads profile and known roles for an authenticated user", async () => {
    const mock = createMockClient();
    const service = createAuthService(() => mock.client);

    mock.maybeSingle.mockResolvedValueOnce({
      data: {
        id: "user-1",
        display_name: "Ada",
        timezone: "UTC",
        avatar_path: null,
        created_at: "2026-12-03T00:00:00Z",
        updated_at: "2026-12-03T00:00:00Z",
      },
      error: null,
    });
    mock.eqRoles.mockResolvedValueOnce({
      data: [
        { role_id: "r1", roles: { key: "learner" } },
        { role_id: "r2", roles: { key: "unknown_future_role" } },
      ],
      error: null,
    });

    const account = await service.loadAccountContext("user-1");
    expect(account.profile?.display_name).toBe("Ada");
    expect(account.roles).toEqual(["learner"]);
  });
});
