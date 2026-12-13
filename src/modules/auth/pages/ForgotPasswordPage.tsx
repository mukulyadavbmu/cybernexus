import { MailCheck } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import { Link } from "react-router";
import { AuthCardLayout } from "@/modules/auth/components/AuthCardLayout";
import { forgotPasswordSchema } from "@/modules/auth/schemas/auth.schemas";
import { authService, type AuthService } from "@/modules/auth/services/authService";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export interface ForgotPasswordPageProps {
  service?: AuthService;
}

export function ForgotPasswordPage({
  service = authService,
}: ForgotPasswordPageProps): React.JSX.Element {
  useDocumentTitle("Forgot Password");

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }

    setEmailError(null);
    setSubmitting(true);

    try {
      await service.requestPasswordReset(parsed.data);
      setSubmitted(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to process password reset request."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCardLayout
      title="Forgot Password"
      description="Request a password recovery link for your CyberNexus account."
      cardTitle="Reset your password"
      cardDescription="Enter your email address to receive a recovery link."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Remembered your password?{" "}
          <Link to={ROUTES.LOGIN} className="text-primary hover:underline">
            Return to Sign In
          </Link>
        </p>
      }
    >
      {submitted ? (
        <div role="status" className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-primary/30 bg-primary/10 p-3.5 text-sm">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">Check your email</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                If an account is registered for that email address, a password recovery link has
                been sent. Check local Mailpit at{" "}
                <code className="font-mono">http://127.0.0.1:54324</code> during local testing.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link to={ROUTES.LOGIN}>Back to Sign In</Link>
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
            <label htmlFor="forgot-email" className="block text-sm font-medium text-foreground">
              Email address
            </label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "forgot-email-error" : undefined}
              placeholder="learner@example.com"
              disabled={submitting}
            />
            {emailError ? (
              <p id="forgot-email-error" className="text-xs text-destructive">
                {emailError}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Sending reset link..." : "Send Reset Link"}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
