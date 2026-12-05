import { Link } from "react-router-dom";
import { Badge, BrandLogo, Card } from "../components/ui";

export function NotFoundPage() {
  return (
    <div className="auth-bg flex min-h-screen flex-col items-center justify-center p-5">
      <div className="mb-6">
        <Link to="/" className="rounded-lg">
          <BrandLogo />
        </Link>
      </div>
      <Card className="w-full max-w-lg p-6 sm:p-8">
        <Badge tone="blue">404</Badge>
        <h1 className="mt-3 text-2xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-muted">
          The route you requested does not exist in SolarIQ.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/" className="button">
            Go to Home
          </Link>
          <Link to="/demo" className="button-secondary">
            Try Demo
          </Link>
          <Link to="/login" className="button-ghost">
            Login
          </Link>
        </div>
      </Card>
    </div>
  );
}
