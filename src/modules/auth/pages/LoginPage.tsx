import { CheckCircle2, LogOut } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { AuthCardLayout } from "@/modules/auth/components/AuthCardLayout";
import { PasswordInput } from "@/modules/auth/components/PasswordInput";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { loginSchema } from "@/modules/auth/schemas/auth.schemas";
import {
  authService,
  resolveSafeRedirectPath,
  type AuthService,
} from "@/modules/auth/services/authService";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export interface LoginPageProps {
  service?: AuthService;
}

interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export function LoginPage({ service = authService }: LoginPageProps): React.JSX.Element {
  useDocumentTitle("Sign In");
  const { status, user, profile, roles, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectTarget = resolveSafeRedirectPath(searchParams.get("redirect"), ROUTES.HOME);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: LoginFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "email" && !nextErrors.email) {
          nextErrors.email = issue.message;
        } else if (field === "password" && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await service.login(parsed.data);
      void navigate(redirectTarget, { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "authenticated" && user) {
    return (
      <AuthCardLayout
        title="Account Sign In"
        description="Email and password authentication powered by Supabase Auth."
        cardTitle="Active Session"
        cardDescription="You are currently signed in to CyberNexus."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-primary/30 bg-primary/10 p-3.5 text-sm">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                {profile?.display_name ?? user.email ?? "Authenticated User"}
              </p>
              {user.email ? <p className="text-xs text-muted-foreground">{user.email}</p> : null}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {roles.length > 0 ? (
                  roles.map((role) => (
                    <Badge key={role} variant="secondary">
                      {role}
                    </Badge>
                  ))
                ) : (
                  <Badge variant="outline">no roles assigned</Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link to={redirectTarget}>Continue</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void signOut();
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </div>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      title="Account Sign In"
      description="Sign in with your CyberNexus email and password via Supabase Auth."
      cardTitle="Sign in to CyberNexus"
      cardDescription="Enter your credentials to access protected learning and governance routes."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <Link to={ROUTES.FORGOT_PASSWORD} className="text-primary hover:underline">
            Forgot password?
          </Link>
          <span>
            New here?{" "}
            <Link to={ROUTES.REGISTER} className="text-primary hover:underline">
              Create an account
            </Link>
          </span>
        </div>
      }
    >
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
          <label htmlFor="login-email" className="block text-sm font-medium text-foreground">
            Email address
          </label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            placeholder="learner@example.com"
            disabled={submitting}
          />
          {fieldErrors.email ? (
            <p id="login-email-error" className="text-xs text-destructive">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="login-password" className="block text-sm font-medium text-foreground">
            Password
          </label>
          <PasswordInput
            id="login-password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
            placeholder="Enter your password"
            disabled={submitting}
          />
          {fieldErrors.password ? (
            <p id="login-password-error" className="text-xs text-destructive">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign In"}
        </Button>
      </form>
    </AuthCardLayout>
  );
}
