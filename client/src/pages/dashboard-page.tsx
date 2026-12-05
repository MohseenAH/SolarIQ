import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Cloud, Droplets, Loader2, SunMedium, Thermometer, Wind, Zap } from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  MetricCard,
  PageHeader,
  State
} from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { api, unwrap } from "../services/api";
import {
  extractApiErrorMessage,
  type DashboardData,
  type FiveDayGenerationResult
} from "../types/api";

export function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedLocationId, setSelectedLocationId] = useState<number | undefined>(undefined);
  const [selectedPanelId, setSelectedPanelId] = useState<number | undefined>(undefined);
  const [actionMsg, setActionMsg] = useState("");
  const [actionError, setActionError] = useState("");

  const detail = useQuery({
    queryKey: [
      "dashboard-forecast",
      user?.id,
      selectedLocationId ?? "default",
      selectedPanelId ?? "default"
    ],
    enabled: Boolean(user?.id),
    queryFn: () => {
      const params = new URLSearchParams();
      if (selectedLocationId) params.set("locationId", String(selectedLocationId));
      if (selectedPanelId) params.set("solarPanelId", String(selectedPanelId));
      const qs = params.toString();
      return api.get(`/api/dashboard/forecast${qs ? `?${qs}` : ""}`).then(unwrap<DashboardData>);
    },
    staleTime: 60_000
  });

  useEffect(() => {
    if (!detail.data) return;
    if (selectedLocationId === undefined && detail.data.selectedLocationId) {
      setSelectedLocationId(detail.data.selectedLocationId);
    }
    if (selectedPanelId === undefined && detail.data.selectedPanelId) {
      setSelectedPanelId(detail.data.selectedPanelId);
    }
  }, [detail.data, selectedLocationId, selectedPanelId]);

  const generateMutation = useMutation({
    mutationFn: async (mode: "today" | "five-day") => {
      const locId = selectedLocationId ?? detail.data?.selectedLocationId;
      const panId = selectedPanelId ?? detail.data?.selectedPanelId;
      if (!locId || !panId) {
        throw new Error("Select a saved location and panel first.");
      }
      if (mode === "five-day") {
        return unwrap<FiveDayGenerationResult>(
          await api.post("/api/forecasts/generate-five-day", {
            locationId: locId,
            solarPanelId: panId
          })
        );
      }
      await api.post("/api/forecasts/generate", { locationId: locId, solarPanelId: panId });
      return null;
    },
    onSuccess: async (fiveDay, mode) => {
      setActionError("");
      setActionMsg(
        mode === "five-day" && fiveDay
          ? `Generated ${fiveDay.daysCovered} date-specific daily forecasts starting ${fiveDay.localToday}.`
          : "Generated today's solar estimate from the latest weather snapshot."
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard-forecast", user?.id] }),
        queryClient.invalidateQueries({ queryKey: ["forecasts", user?.id] })
      ]);
    },
    onError: (err: unknown) => {
      setActionMsg("");
      setActionError(extractApiErrorMessage(err, "Could not generate forecast."));
    }
  });

  const activeLocation = useMemo(
    () =>
      detail.data?.locations.find(
        (l) => l.id === (selectedLocationId ?? detail.data?.selectedLocationId)
      ) || null,
    [detail.data, selectedLocationId]
  );

  const activePanel = useMemo(
    () =>
      detail.data?.panels.find(
        (p) => p.id === (selectedPanelId ?? detail.data?.selectedPanelId)
      ) || null,
    [detail.data, selectedPanelId]
  );

  if (detail.isLoading) return <State>Updating your SolarIQ forecast…</State>;
  if (detail.isError) {
    return (
      <State tone="danger">
        We couldn't load your SolarIQ dashboard. Check your connection and try again.
      </State>
    );
  }

  const d = detail.data!;
  const s = d.summary;

  if (!d.locations.length || !d.panels.length) {
    return (
      <>
        <PageHeader
          title="SolarIQ overview"
          detail="Start with a saved location and solar panel configuration."
        />
        <AlertBanner tone="info" title="Configuration incomplete">
          <Link className="font-semibold text-primary underline" to="/onboarding">
            Complete location &amp; panel setup
          </Link>{" "}
          to generate your first forecast.
        </AlertBanner>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        detail={`${activeLocation?.name ?? "Site"} · ${activePanel?.capacityKw ?? s.panelCapacityKw} kWp installation`}
        actions={
          <Link to="/onboarding" className="button-secondary">
            Configure system
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap gap-4">
            <label className="field min-w-[210px]">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Location
              </span>
              <select
                value={selectedLocationId ?? d.selectedLocationId ?? ""}
                onChange={(e) => setSelectedLocationId(Number(e.target.value))}
              >
                {d.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.timezone})
                  </option>
                ))}
              </select>
            </label>
            <label className="field min-w-[210px]">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Solar panel
              </span>
              <select
                value={selectedPanelId ?? d.selectedPanelId ?? ""}
                onChange={(e) => setSelectedPanelId(Number(e.target.value))}
              >
                {d.panels.map((pan) => (
                  <option key={pan.id} value={pan.id}>
                    {pan.name} ({pan.capacityKw} kW)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate("today")}
            >
              {generateMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {generateMutation.isPending ? "Generating…" : "Generate today's estimate"}
              </span>
            </Button>
            <Button
              type="button"
              secondary
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate("five-day")}
            >
              {generateMutation.isPending ? "Generating…" : "Generate 5-day forecast"}
            </Button>
          </div>
        </div>

        {actionMsg && (
          <div className="mt-4">
            <AlertBanner tone="success">
              <span role="status">{actionMsg}</span>
            </AlertBanner>
          </div>
        )}
        {actionError && (
          <div className="mt-4">
            <AlertBanner tone="danger">
              <span role="alert">{actionError}</span>
            </AlertBanner>
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={`Today (${d.localToday ?? "local"})`}
          value={s.todayProductionKwh !== null ? s.todayProductionKwh.toFixed(2) : "Unavailable"}
          unit={s.todayProductionKwh !== null ? "kWh" : undefined}
          detail={
            s.todayProductionKwh !== null
              ? "Latest estimate for local date"
              : "Not yet generated for today"
          }
          icon={<Zap className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label={`${s.recentWindowDays}-day forecast total`}
          value={s.windowTotalKwh.toFixed(2)}
          unit="kWh"
          detail={`Across ${s.coveredDaysCount} unique covered day${s.coveredDaysCount === 1 ? "" : "s"}`}
          icon={<SunMedium className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Installed capacity"
          value={s.panelCapacityKw.toFixed(1)}
          unit="kWp"
          detail={`${activePanel?.tiltAngle ?? 0}° tilt · ${activePanel?.azimuthAngle ?? 180}° azimuth`}
          icon={<SunMedium className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Weather snapshot"
          value={d.weather ? `${d.weather.cloudCover}` : "—"}
          unit={d.weather ? "% cloud" : undefined}
          detail={
            d.weather
              ? `${d.weather.temperature}°C · ${d.weather.isStale ? `Stale (${d.weather.ageMinutes}m ago)` : `${d.weather.ageMinutes}m ago`}`
              : "No cached weather snapshot"
          }
          icon={<Cloud className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <Card blue>
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
              Today&apos;s estimated generation
            </p>
            <p className="mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              {s.todayProductionKwh !== null ? (
                <>
                  {s.todayProductionKwh.toFixed(2)}{" "}
                  <span className="text-lg font-medium text-blue-100">kWh</span>
                </>
              ) : (
                <span className="text-2xl font-bold">Not generated yet</span>
              )}
            </p>
            <p className="mt-2 text-sm text-blue-100">
              {d.weather
                ? `${d.weather.condition ?? "Observed weather"} · snapshot from ${new Date(d.weather.capturedAt).toLocaleString()}`
                : "Generate a forecast to fetch the latest OpenWeatherMap snapshot."}
            </p>
            {activePanel && (
              <p className="mt-4 text-xs font-medium text-blue-100">
                {activePanel.name} · {activePanel.panelType} · {activePanel.tiltAngle}° tilt ·{" "}
                {activePanel.azimuthAngle}° azimuth
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-xl bg-white/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-blue-100">
                <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Temperature</span>
              </div>
              <p className="mt-1 text-xl font-bold text-white">
                {d.weather ? `${d.weather.temperature}°C` : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-blue-100">
                <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Humidity</span>
              </div>
              <p className="mt-1 text-xl font-bold text-white">
                {d.weather && d.weather.humidity !== null ? `${d.weather.humidity}%` : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-blue-100">
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cloud cover</span>
              </div>
              <p className="mt-1 text-xl font-bold text-white">
                {d.weather ? `${d.weather.cloudCover}%` : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-blue-100">
                <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Wind speed</span>
              </div>
              <p className="mt-1 text-xl font-bold text-white">
                {d.weather && d.weather.windSpeed !== null ? `${d.weather.windSpeed} m/s` : "—"}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Saved daily estimates</h2>
              <p className="text-xs text-muted">
                Latest run per local date (estimates only, not measured meter output).
              </p>
            </div>
            <Badge tone="blue">kWh / day</Badge>
          </div>
          {d.energy.length ? (
            <div className="mt-4 h-64">
              <ResponsiveContainer>
                <AreaChart data={d.energy}>
                  <defs>
                    <linearGradient id="solarBlueArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" />
                  <XAxis dataKey="forecastDate" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="predictedEnergyKwh"
                    name="Estimated kWh"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    fill="url(#solarBlueArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted">
              No saved forecasts for this configuration yet. Generate today&apos;s estimate or a
              5-day forecast above.
            </p>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Weather vs. estimated energy</h2>
              <p className="text-xs text-muted">
                Daily kWh compared against forecast cloud cover (%).
              </p>
            </div>
            <Badge tone="neutral">Forecast inputs</Badge>
          </div>
          {d.energy.length ? (
            <div className="mt-4 h-64">
              <ResponsiveContainer>
                <ComposedChart data={d.energy}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" />
                  <XAxis dataKey="forecastDate" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                  />
                  <Tooltip />
                  <Bar
                    yAxisId="left"
                    dataKey="predictedEnergyKwh"
                    name="Estimated kWh"
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="cloudCover"
                    name="Cloud cover (%)"
                    stroke="#0891B2"
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted">
              Weather comparison appears once daily forecasts are saved.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Recent forecast runs</h2>
            <p className="text-xs text-muted">
              Latest persisted runs for {activeLocation?.name} · {activePanel?.name}.
            </p>
          </div>
          <Link to="/forecasts" className="text-sm font-semibold text-primary hover:underline">
            View full history
          </Link>
        </div>

        {d.recentForecasts.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Estimated energy</th>
                  <th className="py-2.5 pr-4">Temp</th>
                  <th className="py-2.5 pr-4">Cloud cover</th>
                  <th className="py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.recentForecasts.slice(0, 5).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4 font-medium text-ink">{item.forecastDate}</td>
                    <td className="py-2.5 pr-4 font-semibold text-primary">
                      {item.predictedEnergyKwh.toFixed(2)} kWh
                    </td>
                    <td className="py-2.5 pr-4 text-muted">{item.temperature}°C</td>
                    <td className="py-2.5 pr-4 text-muted">{item.cloudCover}%</td>
                    <td className="py-2.5 text-xs text-muted">
                      {item.factors?.weatherInput?.source ?? "snapshot"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">No recent forecast runs recorded yet.</p>
        )}
      </Card>
    </div>
  );
}
