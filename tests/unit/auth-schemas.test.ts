import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/modules/auth/schemas/auth.schemas";

describe("auth validation schemas", () => {
  it("validates login credentials", () => {
    expect(
      loginSchema.safeParse({ email: "user@example.com", password: "secret-password" }).success
    ).toBe(true);
    expect(loginSchema.safeParse({ email: "invalid", password: "" }).success).toBe(false);
  });

  it("validates registration fields and rejects mismatched passwords", () => {
    const valid = registerSchema.safeParse({
      displayName: "Alex Mercer",
      email: "alex@example.com",
      password: "Password123!",
      confirmPassword: "Password123!",
    });
    expect(valid.success).toBe(true);

    const mismatch = registerSchema.safeParse({
      displayName: "Alex Mercer",
      email: "alex@example.com",
      password: "Password123!",
      confirmPassword: "DifferentPassword!",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues.some((issue) => issue.path[0] === "confirmPassword")).toBe(true);
    }

    const shortPass = registerSchema.safeParse({
      displayName: "Alex Mercer",
      email: "alex@example.com",
      password: "short",
      confirmPassword: "short",
    });
    expect(shortPass.success).toBe(false);
  });

  it("validates forgot password email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "user@example.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("validates reset password and confirmation", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword123!",
        confirmPassword: "NewPassword123!",
      }).success
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword123!",
        confirmPassword: "Mismatch",
      }).success
    ).toBe(false);
  });
});
