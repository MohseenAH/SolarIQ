import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Calendar, Cloud, TrendingUp, Zap } from "lucide-react";
import { AlertBanner, Badge, Card, MetricCard, PageHeader, State } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { generateDeterministicSimulatedAnalytics } from "../lib/simulated-analytics";
import { api, unwrap } from "../services/api";
import type { DashboardData } from "../types/api";

export function AnalyticsPage() {
  const { user } = useAuth();
  const [selectedLocationId, setSelectedLocationId] = useState<number | undefined>(undefined);
  const [selectedPanelId, setSelectedPanelId] = useState<number | undefined>(undefined);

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

  const simulatedSeries = useMemo(() => {
    if (!activeLocation || !activePanel) return [];
    return generateDeterministicSimulatedAnalytics({
      locationKey: `${activeLocation.id}-${activeLocation.name}`,
      latitude: activeLocation.latitude,
      capacityKw: activePanel.capacityKw,
      referenceDate: detail.data?.localToday || new Date().toISOString().slice(0, 10)
    });
  }, [activeLocation, activePanel, detail.data?.localToday]);

  if (detail.isLoading) return <State>Loading analytics…</State>;
  if (detail.isError) {
    return <State tone="danger">We couldn&apos;t load your analytics data. Please try again.</State>;
  }

  const d = detail.data!;
  if (!d.locations.length || !d.panels.length) {
    return (
      <>
        <PageHeader title="Analytics" detail="Saved forecast trends and weather factor analysis." />
        <AlertBanner tone="info" title="No configuration found">
          <Link className="font-semibold text-primary underline" to="/onboarding">
            Complete location &amp; panel setup
          </Link>{" "}
          to view analytics.
        </AlertBanner>
      </>
    );
  }

  const energyDays = d.energy;
  const peakDay = energyDays.reduce<(typeof energyDays)[number] | null>(
    (best, curr) => (!best || curr.predictedEnergyKwh > best.predictedEnergyKwh ? curr : best),
    null
  );
  const avgCloud =
    energyDays.length > 0
      ? energyDays.reduce((sum, item) => sum + item.cloudCover, 0) / energyDays.length
      : null;
  const avgTemp =
    energyDays.length > 0
      ? energyDays.reduce((sum, item) => sum + item.temperature, 0) / energyDays.length
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        detail="Saved daily forecast trends, weather factor correlations, and illustrative seasonal modeling."
        actions={
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter location"
              className="w-auto min-w-[160px]"
              value={selectedLocationId ?? d.selectedLocationId ?? ""}
              onChange={(e) => setSelectedLocationId(Number(e.target.value))}
            >
              {d.locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter panel"
              className="w-auto min-w-[160px]"
              value={selectedPanelId ?? d.selectedPanelId ?? ""}
              onChange={(e) => setSelectedPanelId(Number(e.target.value))}
            >
              {d.panels.map((pan) => (
                <option key={pan.id} value={pan.id}>
                  {pan.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Covered days"
          value={String(d.summary.coveredDaysCount)}
          unit="days"
          detail="Unique dates with saved forecasts"
          icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Average daily estimate"
          value={
            d.summary.averageProductionKwh !== null
              ? d.summary.averageProductionKwh.toFixed(2)
              : "Unavailable"
          }
          unit={d.summary.averageProductionKwh !== null ? "kWh/day" : undefined}
          detail="Mean across covered forecast days"
          icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Peak forecast day"
          value={peakDay ? peakDay.predictedEnergyKwh.toFixed(2) : "Unavailable"}
          unit={peakDay ? "kWh" : undefined}
          detail={peakDay ? `On ${peakDay.forecastDate}` : "Generate forecasts to view peak"}
          icon={<Zap className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Mean cloud cover"
          value={avgCloud !== null ? avgCloud.toFixed(0) : "Unavailable"}
          unit={avgCloud !== null ? "%" : undefined}
          detail={avgTemp !== null ? `Mean temp ${avgTemp.toFixed(1)}°C` : "No saved forecast weather"}
          icon={<Cloud className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      {energyDays.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <h2 className="text-base font-semibold text-ink">Daily estimated generation</h2>
            <p className="mt-0.5 text-xs text-muted">Saved daily estimates in kWh</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer>
                <BarChart data={energyDays}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" />
                  <XAxis dataKey="forecastDate" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip />
                  <Bar
                    dataKey="predictedEnergyKwh"
                    name="Estimated kWh"
                    fill="#2563EB"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-ink">Weather factors trend</h2>
            <p className="mt-0.5 text-xs text-muted">
              Cloud cover (%) and ambient temperature (°C) across forecast days
            </p>
            <div className="mt-4 h-64">
              <ResponsiveContainer>
                <LineChart data={energyDays}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" />
                  <XAxis dataKey="forecastDate" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="cloudCover"
                    name="Cloud cover (%)"
                    stroke="#0891B2"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature (°C)"
                    stroke="#D97706"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      ) : (
        <State>
          No saved forecasts for this configuration yet.{" "}
          <Link className="font-semibold text-primary underline" to="/dashboard">
            Generate a forecast from Overview
          </Link>{" "}
          to populate real analytics charts.
        </State>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Deterministic 30-day simulated example
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Computed deterministically in memory from location latitude ({activeLocation?.latitude}
              °) and panel capacity ({activePanel?.capacityKw} kW). Never persisted as real forecast
              history.
            </p>
          </div>
          <Badge tone="warning">
            Simulated example — not measured production or weather observations
          </Badge>
        </div>
        <div className="mt-4 h-64">
          <ResponsiveContainer>
            <AreaChart data={simulatedSeries}>
              <defs>
                <linearGradient id="simAmberArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D97706" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#D97706" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="simulatedEnergyKwh"
                name="Simulated kWh"
                stroke="#D97706"
                strokeWidth={2}
                fill="url(#simAmberArea)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
