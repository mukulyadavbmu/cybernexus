import { CheckCircle2 } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import { AuthCardLayout } from "@/modules/auth/components/AuthCardLayout";
import { PasswordInput } from "@/modules/auth/components/PasswordInput";
import { registerSchema } from "@/modules/auth/schemas/auth.schemas";
import { authService, type AuthService } from "@/modules/auth/services/authService";
import type { RegisterResult } from "@/modules/auth/types/auth.types";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export interface RegisterPageProps {
  service?: AuthService;
}

interface RegisterFieldErrors {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function RegisterPage({ service = authService }: RegisterPageProps): React.JSX.Element {
  useDocumentTitle("Create Account");
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<RegisterResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = registerSchema.safeParse({
      displayName,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: RegisterFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "displayName" && !nextErrors.displayName) {
          nextErrors.displayName = issue.message;
        } else if (field === "email" && !nextErrors.email) {
          nextErrors.email = issue.message;
        } else if (field === "password" && !nextErrors.password) {
          nextErrors.password = issue.message;
        } else if (field === "confirmPassword" && !nextErrors.confirmPassword) {
          nextErrors.confirmPassword = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const registration = await service.register(parsed.data);
      if (!registration.needsEmailVerification) {
        void navigate(ROUTES.HOME, { replace: true });
        return;
      }
      setResult(registration);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to register account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      title="Create Account"
      description="Register a new CyberNexus learner account."
      cardTitle="Register for CyberNexus"
      cardDescription="New accounts are initialised with a personal profile and the learner role."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link to={ROUTES.LOGIN} className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      {result ? (
        <div role="status" className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-primary/30 bg-primary/10 p-3.5 text-sm">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">Verification email sent</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Check the inbox for{" "}
                <span className="font-medium text-foreground">{result.email}</span> and follow the
                verification link before signing in. In local development, inspect Mailpit at{" "}
                <code className="font-mono">http://127.0.0.1:54324</code>.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link to={ROUTES.LOGIN}>Proceed to Sign In</Link>
          </Button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="space-y-4"
        >
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="register-display-name"
              className="block text-sm font-medium text-foreground"
            >
              Display name
            </label>
            <Input
              id="register-display-name"
              name="displayName"
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.displayName)}
              aria-describedby={fieldErrors.displayName ? "register-display-name-error" : undefined}
              placeholder="Alex Mercer"
              disabled={submitting}
            />
            {fieldErrors.displayName ? (
              <p id="register-display-name-error" className="text-xs text-destructive">
                {fieldErrors.displayName}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-email" className="block text-sm font-medium text-foreground">
              Email address
            </label>
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
              placeholder="learner@example.com"
              disabled={submitting}
            />
            {fieldErrors.email ? (
              <p id="register-email-error" className="text-xs text-destructive">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="register-password"
              className="block text-sm font-medium text-foreground"
            >
              Password
            </label>
            <PasswordInput
              id="register-password"
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "register-password-error" : undefined}
              placeholder="Minimum 8 characters"
              disabled={submitting}
            />
            {fieldErrors.password ? (
              <p id="register-password-error" className="text-xs text-destructive">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="register-confirm-password"
              className="block text-sm font-medium text-foreground"
            >
              Confirm password
            </label>
            <PasswordInput
              id="register-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? "register-confirm-password-error" : undefined
              }
              placeholder="Re-enter your password"
              disabled={submitting}
            />
            {fieldErrors.confirmPassword ? (
              <p id="register-confirm-password-error" className="text-xs text-destructive">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Creating account..." : "Create Account"}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
