import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AlertBanner, BrandLogo, Button, Card } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { extractApiError } from "../types/api";

type AuthFieldErrors = {
  name?: string;
  email?: string;
  password?: string;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IS_PUBLIC_DEMO_MODE = import.meta.env.VITE_PUBLIC_DEMO_MODE === "true";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isRegister = mode === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function validateFields(): AuthFieldErrors {
    const next: AuthFieldErrors = {};
    if (isRegister && name.trim().length < 2) {
      next.name = "Name must be at least 2 characters.";
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (password.length < 8) {
      next.password = "Password must be at least 8 characters.";
    }
    return next;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (IS_PUBLIC_DEMO_MODE) return;
    setError("");
    const validationErrors = validateFields();
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await auth.register(name.trim(), email.trim(), password);
        navigate("/onboarding", { replace: true });
      } else {
        await auth.login(email.trim(), password);
        const from = (location.state as { from?: string } | null)?.from;
        navigate(from || "/dashboard", { replace: true });
      }
    } catch (err: unknown) {
      const fallback = isRegister
        ? "Unable to create your account right now. Please try again."
        : "Unable to sign in right now. Please try again.";
      const info = extractApiError(err, fallback);
      if (info.fields) {
        setFieldErrors({
          name: info.fields.name,
          email: info.fields.email,
          password: info.fields.password
        });
      }
      setError(info.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-bg flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="rounded-lg">
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <Link to="/" className="button-ghost">
              Home
            </Link>
            <Link to="/demo" className="button-secondary">
              Try Demo
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 grid grid-cols-2 border-b border-border">
            <Link
              to="/login"
              onClick={() => {
                setError("");
                setFieldErrors({});
              }}
              className={`pb-3 text-center text-sm font-semibold transition ${
                !isRegister
                  ? "border-b-2 border-primary text-primary"
                  : "text-muted hover:text-ink"
              }`}
            >
              Login
            </Link>
            <Link
              to="/register"
              onClick={() => {
                setError("");
                setFieldErrors({});
              }}
              className={`pb-3 text-center text-sm font-semibold transition ${
                isRegister
                  ? "border-b-2 border-primary text-primary"
                  : "text-muted hover:text-ink"
              }`}
            >
              Register
            </Link>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {IS_PUBLIC_DEMO_MODE
              ? "Accounts unavailable in public demo"
              : isRegister
                ? "Create your SolarIQ account"
                : "Welcome back"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Physics-based solar planning for your installations.
          </p>

          {IS_PUBLIC_DEMO_MODE ? (
            <div className="mt-6 space-y-4">
              <AlertBanner tone="warning" title="Public demo release">
                Account sign-in, registration, and saved forecast persistence require the Express API
                and MySQL database, which are offline in this frontend-only public release.
              </AlertBanner>
              <p className="text-sm text-muted">
                Use the browser-based solar calculator to estimate daily energy, monthly output, and
                electricity savings without an account.
              </p>
              <Link to="/demo" className="button w-full">
                Open interactive solar calculator
              </Link>
              <Link to="/" className="button-secondary w-full">
                Back to home
              </Link>
            </div>
          ) : (
            <>
              <form className="mt-6 space-y-4" noValidate onSubmit={(e) => void submit(e)}>
                {isRegister && (
                  <div className="field">
                    <label htmlFor="auth-name" className="block text-sm font-semibold text-ink">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      name="name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) {
                          setFieldErrors((prev) => ({ ...prev, name: undefined }));
                        }
                      }}
                      placeholder="Your name"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      aria-invalid={Boolean(fieldErrors.name)}
                    />
                    {fieldErrors.name && (
                      <p className="error" role="alert">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                )}

                <div className="field">
                  <label htmlFor="auth-email" className="block text-sm font-semibold text-ink">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                    autoComplete="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                  />
                  {fieldErrors.email && (
                    <p className="error" role="alert">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="auth-password" className="block text-sm font-semibold text-ink">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                      placeholder="At least 8 characters"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      className="pr-11"
                      aria-invalid={Boolean(fieldErrors.password)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="error" role="alert">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {error && (
                  <AlertBanner tone="danger">
                    <span role="alert">{error}</span>
                  </AlertBanner>
                )}

                <Button type="submit" disabled={loading} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {loading
                      ? isRegister
                        ? "Creating account…"
                        : "Signing in…"
                      : isRegister
                        ? "Create account"
                        : "Sign in"}
                  </span>
                </Button>
              </form>

              <p className="mt-5 text-center text-sm text-muted">
                {isRegister ? "Already have an account?" : "New to SolarIQ?"}{" "}
                <Link
                  className="font-semibold text-primary hover:underline"
                  to={isRegister ? "/login" : "/register"}
                >
                  {isRegister ? "Sign in" : "Create an account"}
                </Link>
              </p>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
