import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertBanner, Badge, Button, Card, PageHeader, State } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { api, unwrap } from "../services/api";
import type { Forecast, Location, PaginatedForecasts, Panel } from "../types/api";

const PAGE_SIZE = 25;

export function ForecastsPage() {
  const { user } = useAuth();
  const [offset, setOffset] = useState(0);
  const [locationId, setLocationId] = useState("");
  const [solarPanelId, setSolarPanelId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedForecast, setSelectedForecast] = useState<Forecast | null>(null);

  const locations = useQuery({
    queryKey: ["locations", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => api.get("/api/locations").then(unwrap<Location[]>)
  });

  const panels = useQuery({
    queryKey: ["panels", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => api.get("/api/panels").then(unwrap<Panel[]>)
  });

  const forecasts = useQuery({
    queryKey: ["forecasts", user?.id, offset, locationId, solarPanelId, fromDate, toDate],
    enabled: Boolean(user?.id),
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset)
      });
      if (locationId) params.set("locationId", locationId);
      if (solarPanelId) params.set("solarPanelId", solarPanelId);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      return api.get(`/api/forecasts?${params.toString()}`).then(unwrap<PaginatedForecasts>);
    }
  });

  const total = forecasts.data?.total ?? 0;
  const items = forecasts.data?.items ?? [];
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Forecast history"
        detail="Saved daily estimate runs with immutable input snapshots for transparent auditing."
        actions={<Badge tone="blue">{total} total runs</Badge>}
      />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="field">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Location
            </span>
            <select
              value={locationId}
              onChange={(e) => {
                setLocationId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All locations</option>
              {(locations.data || []).map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">Panel</span>
            <select
              value={solarPanelId}
              onChange={(e) => {
                setSolarPanelId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All panels</option>
              {(panels.data || []).map((pan) => (
                <option key={pan.id} value={pan.id}>
                  {pan.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              From date
            </span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setOffset(0);
              }}
            />
          </label>
          <label className="field">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              To date
            </span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setOffset(0);
              }}
            />
          </label>
        </div>
      </Card>

      {forecasts.isLoading ? (
        <State>Loading forecast history…</State>
      ) : forecasts.isError ? (
        <State tone="danger">We couldn&apos;t load your history. Try again shortly.</State>
      ) : !items.length ? (
        <AlertBanner tone="info" title="No matching forecasts found">
          <Link className="font-semibold text-primary underline" to="/dashboard">
            Generate a forecast from Overview
          </Link>{" "}
          or clear your active filters.
        </AlertBanner>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Estimated energy</th>
                  <th className="py-3 pr-4">Peak POA</th>
                  <th className="py-3 pr-4">Temp</th>
                  <th className="py-3 pr-4">Cloud cover</th>
                  <th className="py-3 pr-4">Weather source</th>
                  <th className="py-3">Provenance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((forecast) => (
                  <tr key={forecast.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-ink">{forecast.forecastDate}</td>
                    <td className="py-3 pr-4 font-semibold text-primary">
                      {forecast.predictedEnergyKwh.toFixed(2)} kWh
                    </td>
                    <td className="py-3 pr-4 text-muted">
                      {forecast.adjustedIrradiance.toFixed(0)} W/m²
                    </td>
                    <td className="py-3 pr-4 text-muted">{forecast.temperature}°C</td>
                    <td className="py-3 pr-4 text-muted">{forecast.cloudCover}%</td>
                    <td className="py-3 pr-4 text-xs text-muted">
                      {forecast.factors?.weatherInput?.source || "snapshot"}
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        className="font-semibold text-primary hover:underline"
                        onClick={() =>
                          setSelectedForecast((curr) =>
                            curr?.id === forecast.id ? null : forecast
                          )
                        }
                      >
                        {selectedForecast?.id === forecast.id ? "Hide" : "Inspect"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
            <span className="text-muted">
              Showing {offset + 1}–{Math.min(offset + items.length, total)} of {total} runs (page{" "}
              {currentPage} of {totalPages})
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                secondary
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                type="button"
                secondary
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {selectedForecast && (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">
              Run #{selectedForecast.id} provenance ({selectedForecast.forecastDate})
            </h2>
            <Button variant="ghost" onClick={() => setSelectedForecast(null)}>
              Close
            </Button>
          </div>
          <div className="mt-4 grid gap-4 text-sm md:grid-cols-3">
            <div className="rounded-lg border border-border bg-canvas p-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Model</h3>
              <p className="mt-2 text-ink">
                Version:{" "}
                {selectedForecast.factors?.modelVersion || selectedForecast.factors?.model || "v1"}
              </p>
              <p className="text-muted">
                Daylight: {selectedForecast.factors?.daylightHours ?? "—"} h
              </p>
              <p className="text-muted">
                POA irradiation: {selectedForecast.factors?.poaIrradiationKwhM2 ?? "—"} kWh/m²
              </p>
            </div>
            <div className="rounded-lg border border-border bg-canvas p-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Saved location &amp; panel
              </h3>
              <p className="mt-2 text-ink">
                Location:{" "}
                {selectedForecast.factors?.locationInput?.name ?? `#${selectedForecast.locationId}`}{" "}
                ({selectedForecast.factors?.locationInput?.latitude ?? "—"},{" "}
                {selectedForecast.factors?.locationInput?.longitude ?? "—"})
              </p>
              <p className="text-muted">
                Panel:{" "}
                {selectedForecast.factors?.panelInput?.name ?? `#${selectedForecast.solarPanelId}`}{" "}
                ({selectedForecast.factors?.panelInput?.capacityKw ?? "—"} kW, tilt{" "}
                {selectedForecast.factors?.panelInput?.tiltAngle ?? "—"}°)
              </p>
            </div>
            <div className="rounded-lg border border-border bg-canvas p-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Weather snapshot
              </h3>
              <p className="mt-2 text-ink">
                Source: {selectedForecast.factors?.weatherInput?.source ?? "—"}
              </p>
              <p className="text-muted">
                Observation:{" "}
                {selectedForecast.factors?.weatherInput?.observationAt
                  ? new Date(selectedForecast.factors.weatherInput.observationAt).toLocaleString()
                  : "Unavailable"}
              </p>
              <p className="text-muted">
                Retrieved:{" "}
                {selectedForecast.factors?.weatherInput?.retrievedAt
                  ? new Date(selectedForecast.factors.weatherInput.retrievedAt).toLocaleString()
                  : "—"}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
