import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertBanner, Badge, Card, PageHeader, State } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { api, unwrap } from "../services/api";
import type { DashboardData } from "../types/api";

type PlanningNote = {
  id: string;
  tone: "info" | "warning";
  title: string;
  detail: string;
};

export function InsightsPage() {
  const { user } = useAuth();

  const detail = useQuery({
    queryKey: ["dashboard-forecast", user?.id, "default", "default"],
    enabled: Boolean(user?.id),
    queryFn: () => api.get("/api/dashboard/forecast").then(unwrap<DashboardData>),
    staleTime: 60_000
  });

  if (detail.isLoading) return <State>Analyzing forecast conditions…</State>;
  if (detail.isError) {
    return <State tone="danger">We couldn&apos;t load your forecast insights. Please try again.</State>;
  }

  const d = detail.data!;
  if (!d.locations.length || !d.panels.length) {
    return (
      <>
        <PageHeader
          title="Insights & recommendations"
          detail="Rule-based energy-planning guidance derived from your forecast weather inputs."
        />
        <AlertBanner tone="info" title="Configuration incomplete">
          <Link className="font-semibold text-primary underline" to="/onboarding">
            Complete location &amp; panel setup
          </Link>{" "}
          to receive forecast-based planning notes.
        </AlertBanner>
      </>
    );
  }

  const notes: PlanningNote[] = [];

  if (!d.weather) {
    notes.push({
      id: "no-weather",
      tone: "info",
      title: "No cached weather snapshot yet",
      detail:
        "Generate today's estimate or a 5-day forecast on the Overview page to populate weather-aware planning notes."
    });
  } else if (d.weather.isStale) {
    notes.push({
      id: "stale-weather",
      tone: "warning",
      title: `Cached weather snapshot is ${d.weather.ageMinutes} minutes old`,
      detail:
        "Generate a fresh forecast from Overview when you want updated OpenWeatherMap conditions."
    });
  }

  const cloudyDays = d.energy.filter((item) => item.cloudCover >= 60);
  if (cloudyDays.length > 0) {
    notes.push({
      id: "cloudy-days",
      tone: "warning",
      title: `Higher cloud cover expected on ${cloudyDays.length} forecast day${cloudyDays.length === 1 ? "" : "s"}`,
      detail: `Expected cloud cover >= 60% on ${cloudyDays.map((c) => c.forecastDate).join(", ")}. Lower estimated output on these days reflects forecast weather conditions, not an equipment fault.`
    });
  }

  const hotDays = d.energy.filter((item) => item.temperature >= 35);
  if (hotDays.length > 0) {
    notes.push({
      id: "thermal-derating",
      tone: "info",
      title: "Warm ambient temperatures may reduce module efficiency",
      detail: `Forecast temperatures >= 35°C (${hotDays.map((h) => `${h.forecastDate}: ${h.temperature}°C`).join(", ")}) trigger NOCT-based thermal derating in the physics model.`
    });
  }

  const peakDay = d.energy.reduce<(typeof d.energy)[number] | null>(
    (best, curr) => (!best || curr.predictedEnergyKwh > best.predictedEnergyKwh ? curr : best),
    null
  );
  if (peakDay) {
    notes.push({
      id: "peak-load-shift",
      tone: "info",
      title: `Highest forecast generation: ${peakDay.forecastDate} (${peakDay.predictedEnergyKwh.toFixed(2)} kWh)`,
      detail:
        "Consider scheduling flexible high-draw household or facility loads (such as EV charging, water pumping, or laundry) during clear midday hours on higher-generation days."
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights & recommendations"
        detail="Simple rule-based planning guidance derived from your saved forecast inputs."
        actions={<Badge tone="neutral">Forecast-based guidance only</Badge>}
      />

      <AlertBanner tone="info" title="Expected conditions vs. measured equipment diagnostics">
        SolarIQ does not connect to physical inverters or live meters. All notes below reflect
        forecast weather and physics-model inputs rather than active hardware alerts or measured
        equipment faults.
      </AlertBanner>

      <Card>
        <h2 className="text-base font-semibold text-ink">Planning recommendations</h2>
        <div className="mt-4 space-y-3">
          {notes.length > 0 ? (
            notes.map((note) => (
              <AlertBanner key={note.id} tone={note.tone} title={note.title}>
                {note.detail}
              </AlertBanner>
            ))
          ) : (
            <p className="text-sm text-muted">
              Generate forecasts on the Overview page to see weather-based planning notes here.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
