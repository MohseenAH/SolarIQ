import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, CloudSun, ShieldCheck, SunMedium } from "lucide-react";
import { Badge, BrandLogo, Card } from "../components/ui";

const FEATURES = [
  {
    icon: SunMedium,
    title: "Solar geometry & POA model",
    body: "Integrates clear-sky plane-of-array irradiance over the solar day from site latitude, tilt, and azimuth, adjusted for cloud cover and cell temperature."
  },
  {
    icon: CloudSun,
    title: "Five-day weather outlook",
    body: "Server-side OpenWeatherMap integration caches current snapshots and groups 3-hour forecast slots in your installation's local timezone."
  },
  {
    icon: BarChart3,
    title: "Auditable forecast history",
    body: "Every saved estimate records its location coordinates, panel parameters, and weather timestamp so historical runs remain transparent."
  }
];

const IS_PUBLIC_DEMO_MODE = import.meta.env.VITE_PUBLIC_DEMO_MODE === "true";

export function LandingPage() {
  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="rounded-lg">
            <BrandLogo />
          </Link>
          <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
            <Link to="/demo" className="button">
              Try Demo
            </Link>
            <Link to="/login" className="button-secondary">
              {IS_PUBLIC_DEMO_MODE ? "Account Status" : "Login"}
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero-bg border-b border-border px-4 py-20 text-center sm:px-6 sm:py-24">
          <div className="mx-auto max-w-4xl">
            <Badge tone="blue">WEATHER-AWARE SOLAR PLANNING</Badge>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-blue-950 sm:text-6xl sm:leading-[1.08]">
              Know your solar potential.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-muted sm:text-lg">
              Estimate daily and five-day solar energy generation, inspect weather factors, and
              manage installations with deterministic physics-based forecasting.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/demo" className="button px-6 py-3 text-base">
                <span>Try Demo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/login" className="button-secondary px-6 py-3 text-base">
                {IS_PUBLIC_DEMO_MODE ? "Account Status" : "Login"}
              </Link>
            </div>
            {IS_PUBLIC_DEMO_MODE && (
              <p className="mt-4 text-xs font-medium text-muted">
                Public Demo Release · Interactive calculator is active; account login and saved
                cloud forecasts require the backend service.
              </p>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" id="method">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-ink">
                Transparent physics-based forecasting
              </h2>
              <p className="mt-1 text-sm text-muted">
                Designed for clear engineering assumptions—without opaque claims or simulated live telemetry.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-muted">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Estimates, not measured inverter output</span>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <Card key={title} className="flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-canvas px-4 py-6 text-center text-xs text-muted sm:px-6">
        SolarIQ · Deterministic physics-based planning estimates, not measured production.
      </footer>
    </div>
  );
}
