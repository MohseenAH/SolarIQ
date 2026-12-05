import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "./features/auth/auth-context";
import { useAuth } from "./features/auth/use-auth";
import { AppLayout } from "./layouts/app-layout";
import { AuthPage } from "./pages/auth-page";
import { DemoPage } from "./pages/demo-page";
import { LandingPage } from "./pages/landing-page";
import { NotFoundPage } from "./pages/not-found-page";

const OnboardingPage = lazy(() =>
  import("./pages/onboarding-page").then((m) => ({ default: m.OnboardingPage }))
);
const DashboardPage = lazy(() =>
  import("./pages/dashboard-page").then((m) => ({ default: m.DashboardPage }))
);
const AnalyticsPage = lazy(() =>
  import("./pages/analytics-page").then((m) => ({ default: m.AnalyticsPage }))
);
const ForecastsPage = lazy(() =>
  import("./pages/forecasts-page").then((m) => ({ default: m.ForecastsPage }))
);
const InsightsPage = lazy(() =>
  import("./pages/insights-page").then((m) => ({ default: m.InsightsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/settings-page").then((m) => ({ default: m.SettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false
    }
  }
});

function Protected() {
  const { user, ready, ensureInitialized } = useAuth();
  const location = useLocation();

  useEffect(() => {
    void ensureInitialized();
  }, [ensureInitialized]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-8 text-sm text-muted">
        Restoring your SolarIQ session…
      </div>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-canvas p-8 text-sm text-muted">
              Loading page…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route element={<Protected />}>
              <Route element={<AppLayout />}>
                <Route path="/onboarding" element={<OnboardingPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/forecasts" element={<ForecastsPage />} />
                <Route path="/insights" element={<InsightsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </QueryClientProvider>
  );
}
