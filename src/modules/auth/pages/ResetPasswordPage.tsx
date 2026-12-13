import { CheckCircle2 } from "lucide-react";
import { useEffect, useState, type SubmitEvent } from "react";
import { Link } from "react-router";
import { AuthCardLayout } from "@/modules/auth/components/AuthCardLayout";
import { PasswordInput } from "@/modules/auth/components/PasswordInput";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { resetPasswordSchema } from "@/modules/auth/schemas/auth.schemas";
import { authService, type AuthService } from "@/modules/auth/services/authService";
import { LoadingState } from "@/shared/components/loading-state";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export interface ResetPasswordPageProps {
  service?: AuthService;
}

interface ResetFieldErrors {
  password?: string;
  confirmPassword?: string;
}

export function ResetPasswordPage({
  service = authService,
}: ResetPasswordPageProps): React.JSX.Element {
  useDocumentTitle("Reset Password");
  const { status, isConfigured } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ResetFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [anonymousRecoverySession, setAnonymousRecoverySession] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isConfigured || status !== "anonymous") {
      return;
    }

    let active = true;
    void service.hasActiveSession().then((exists) => {
      if (active) {
        setAnonymousRecoverySession(exists);
      }
    });

    return () => {
      active = false;
    };
  }, [isConfigured, service, status]);

  const hasRecoverySession: boolean | null = !isConfigured
    ? false
    : status === "authenticated"
      ? true
      : status === "loading"
        ? null
        : anonymousRecoverySession;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const nextErrors: ResetFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "password" && !nextErrors.password) {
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
      await service.updatePassword(parsed.data);
      setUpdated(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to update password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      title="Reset Password"
      description="Set a new password after opening a valid recovery link."
      cardTitle="Choose a new password"
      cardDescription="Your new password must be at least 8 characters."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          <Link to={ROUTES.LOGIN} className="text-primary hover:underline">
            Return to Sign In
          </Link>
        </p>
      }
    >
      {updated ? (
        <div role="status" className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-primary/30 bg-primary/10 p-3.5 text-sm">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">Password updated</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your password has been changed. You can continue using your CyberNexus session.
              </p>
            </div>
          </div>
          <Button asChild size="sm" className="w-full">
            <Link to={ROUTES.HOME}>Go to Overview</Link>
          </Button>
        </div>
      ) : hasRecoverySession === null ? (
        <LoadingState label="Checking recovery session..." className="min-h-[8rem]" />
      ) : !hasRecoverySession ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
          >
            Invalid or expired password recovery link. Request a new password reset email to
            continue.
          </div>
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link to={ROUTES.FORGOT_PASSWORD}>Request New Reset Link</Link>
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
            <label htmlFor="reset-password" className="block text-sm font-medium text-foreground">
              New password
            </label>
            <PasswordInput
              id="reset-password"
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "reset-password-error" : undefined}
              placeholder="Minimum 8 characters"
              disabled={submitting}
            />
            {fieldErrors.password ? (
              <p id="reset-password-error" className="text-xs text-destructive">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm-password"
              className="block text-sm font-medium text-foreground"
            >
              Confirm new password
            </label>
            <PasswordInput
              id="reset-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
              }}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? "reset-confirm-password-error" : undefined
              }
              placeholder="Re-enter your new password"
              disabled={submitting}
            />
            {fieldErrors.confirmPassword ? (
              <p id="reset-confirm-password-error" className="text-xs text-destructive">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Updating password..." : "Update Password"}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
