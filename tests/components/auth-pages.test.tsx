import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import { ForgotPasswordPage } from "@/modules/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/modules/auth/pages/LoginPage";
import { RegisterPage } from "@/modules/auth/pages/RegisterPage";
import { ResetPasswordPage } from "@/modules/auth/pages/ResetPasswordPage";
import type { AuthService } from "@/modules/auth/services/authService";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";

function createMockService(overrides: Partial<AuthService> = {}): AuthService {
  return {
    register: vi.fn().mockResolvedValue({ email: "new@example.com", needsEmailVerification: true }),
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    requestPasswordReset: vi.fn().mockResolvedValue(undefined),
    updatePassword: vi.fn().mockResolvedValue(undefined),
    hasActiveSession: vi.fn().mockResolvedValue(false),
    loadAccountContext: vi.fn().mockResolvedValue({ profile: null, roles: [] }),
    ...overrides,
  };
}

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: "anonymous",
    isConfigured: true,
    user: null,
    session: null,
    profile: null,
    roles: [],
    error: null,
    hasRole: () => false,
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function renderAuthPage(
  element: React.JSX.Element,
  authOverrides: Partial<AuthContextValue> = {},
  initialEntry = "/"
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider value={createAuthValue(authOverrides)}>{element}</AuthContext.Provider>
    </MemoryRouter>
  );
}

describe("authentication pages", () => {
  it("shows configuration warning when Supabase environment is missing", () => {
    const service = createMockService();
    renderAuthPage(<LoginPage service={service} />, { isConfigured: false });

    expect(screen.getByRole("status")).toHaveTextContent("Local Supabase not configured");
  });

  it("validates login inputs, supports password visibility toggle, and shows credential errors", async () => {
    const user = userEvent.setup();
    const service = createMockService({
      login: vi.fn().mockRejectedValue(new Error("Invalid email or password.")),
    });

    renderAuthPage(<LoginPage service={service} />);

    await user.click(screen.getByRole("button", { name: "Sign In" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.type(screen.getByLabelText("Email address"), "learner@example.com");
    await user.type(passwordInput, "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("validates registration form and displays email verification confirmation", async () => {
    const user = userEvent.setup();
    const service = createMockService();

    renderAuthPage(<RegisterPage service={service} />);

    await user.type(screen.getByLabelText("Display name"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Email address"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPassword1!");
    await user.type(screen.getByLabelText("Confirm password"), "MismatchPassword1!");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(service.register).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Confirm password"));
    await user.type(screen.getByLabelText("Confirm password"), "StrongPassword1!");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Verification email sent");
  });

  it("handles forgot password validation and non-enumerating confirmation", async () => {
    const user = userEvent.setup();
    const service = createMockService();

    renderAuthPage(<ForgotPasswordPage service={service} />);

    await user.click(screen.getByRole("button", { name: "Send Reset Link" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Email address"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /If an account is registered for that email address/i
    );
  });

  it("rejects reset password when no recovery session exists and allows update when active", async () => {
    const user = userEvent.setup();
    const noSessionService = createMockService({
      hasActiveSession: vi.fn().mockResolvedValue(false),
    });

    renderAuthPage(<ResetPasswordPage service={noSessionService} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Invalid or expired password recovery link/i
    );

    const activeService = createMockService({
      hasActiveSession: vi.fn().mockResolvedValue(true),
    });
    renderAuthPage(<ResetPasswordPage service={activeService} />, {
      status: "authenticated",
    });

    await user.type(screen.getByLabelText("New password"), "UpdatedPass123!");
    await user.type(screen.getByLabelText("Confirm new password"), "UpdatedPass123!");
    await user.click(screen.getByRole("button", { name: "Update Password" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Password updated");
    expect(activeService.updatePassword).toHaveBeenCalledWith({
      password: "UpdatedPass123!",
      confirmPassword: "UpdatedPass123!",
    });
  });
});
