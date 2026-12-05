import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Calculator,
  Clock,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Plus,
  Settings,
  X
} from "lucide-react";
import { BrandLogo, Button } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";

const navItems = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "Analytics", path: "/analytics", icon: BarChart3 },
  { label: "Forecast history", path: "/forecasts", icon: Clock },
  { label: "Insights", path: "/insights", icon: Lightbulb },
  { label: "Settings", path: "/settings", icon: Settings }
];

export function AppLayout() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-surface">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-slate-600 hover:bg-slate-50 md:hidden"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/dashboard" className="rounded-lg">
              <BrandLogo size="sm" />
            </Link>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <Link
              to="/demo"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-blue-50 hover:text-primary sm:inline-flex"
            >
              <Calculator className="h-4 w-4" aria-hidden="true" />
              <span>Public demo</span>
            </Link>
            {user?.name && (
              <span className="hidden rounded-full border border-border bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 sm:inline">
                {user.name}
              </span>
            )}
            <Button variant="ghost" onClick={() => void handleSignOut()} className="px-2.5 py-1.5">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="grid md:grid-cols-[232px_1fr]">
        <aside
          aria-label="Application navigation"
          className={`${
            mobileOpen ? "flex" : "hidden"
          } flex-col gap-1.5 border-b border-border bg-surface px-3 py-4 md:flex md:min-h-[calc(100vh-64px)] md:border-b-0 md:border-r`}
        >
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Workspace
          </div>
          {navItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "border-l-[3px] border-primary bg-blue-50 font-semibold text-blue-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-ink"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="my-2 border-t border-border" />

          <Link
            to="/onboarding"
            onClick={() => setMobileOpen(false)}
            className="button w-full justify-center"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New installation</span>
          </Link>

          <Link
            to="/demo"
            onClick={() => setMobileOpen(false)}
            className="button-ghost mt-1 justify-start sm:hidden"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Public demo</span>
          </Link>
        </aside>

        <main className="min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
