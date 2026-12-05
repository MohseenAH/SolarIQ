import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Loader2, MapPin, Sliders, Sparkles } from "lucide-react";
import { AlertBanner, Badge, Button, Card, PageHeader, State } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { api, unwrap } from "../services/api";
import { extractApiErrorMessage, type Location, type Panel } from "../types/api";

type OnboardingDraft = {
  step: 1 | 2 | 3;
  selectedLocationId: number | null;
  selectedPanelId: number | null;
  locationForm: {
    name: string;
    city: string;
    country: string;
    latitude: string;
    longitude: string;
    timezone: string;
  };
  panelForm: {
    name: string;
    panelType: string;
    capacityKw: string;
    efficiency: string;
    tiltAngle: string;
    azimuthAngle: string;
  };
};

const PRESET_COORDINATES = [
  { label: "Pune, India", city: "Pune", country: "India", lat: "18.5204", lon: "73.8567", tz: "Asia/Kolkata" },
  { label: "Bengaluru, India", city: "Bengaluru", country: "India", lat: "12.9716", lon: "77.5946", tz: "Asia/Kolkata" },
  { label: "New Delhi, India", city: "New Delhi", country: "India", lat: "28.6139", lon: "77.2090", tz: "Asia/Kolkata" },
  { label: "London, UK", city: "London", country: "United Kingdom", lat: "51.5072", lon: "-0.1276", tz: "Europe/London" }
];

const DEFAULT_DRAFT: OnboardingDraft = {
  step: 1,
  selectedLocationId: null,
  selectedPanelId: null,
  locationForm: {
    name: "",
    city: "",
    country: "",
    latitude: "",
    longitude: "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
  },
  panelForm: {
    name: "",
    panelType: "Monocrystalline",
    capacityKw: "5",
    efficiency: "0.20",
    tiltAngle: "20",
    azimuthAngle: "180"
  }
};

function readDraft(key: string): OnboardingDraft {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    return {
      step: parsed.step === 2 || parsed.step === 3 ? parsed.step : 1,
      selectedLocationId: typeof parsed.selectedLocationId === "number" ? parsed.selectedLocationId : null,
      selectedPanelId: typeof parsed.selectedPanelId === "number" ? parsed.selectedPanelId : null,
      locationForm: { ...DEFAULT_DRAFT.locationForm, ...(parsed.locationForm || {}) },
      panelForm: { ...DEFAULT_DRAFT.panelForm, ...(parsed.panelForm || {}) }
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz.trim() }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

const STEPS = [
  { id: 1 as const, label: "Location", icon: MapPin },
  { id: 2 as const, label: "Solar configuration", icon: Sliders },
  { id: 3 as const, label: "Review & generate", icon: Sparkles }
];

export function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const draftKey = useMemo(() => `solariq_onboarding_draft_${user?.id ?? "anon"}`, [user?.id]);

  const [draft, setDraft] = useState<OnboardingDraft>(() => readDraft(draftKey));
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const locationsQuery = useQuery({
    queryKey: ["locations", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => api.get("/api/locations").then(unwrap<Location[]>)
  });

  const panelsQuery = useQuery({
    queryKey: ["panels", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => api.get("/api/panels").then(unwrap<Panel[]>)
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      /* Ignore storage quota errors. */
    }
  }, [draft, draftKey]);

  useEffect(() => {
    const locs = locationsQuery.data;
    const pans = panelsQuery.data;
    if (!locs || !pans) return;

    setDraft((prev) => {
      const validLocId =
        prev.selectedLocationId && locs.some((l) => l.id === prev.selectedLocationId)
          ? prev.selectedLocationId
          : locs[0]?.id ?? null;
      const validPanelId =
        prev.selectedPanelId && pans.some((p) => p.id === prev.selectedPanelId)
          ? prev.selectedPanelId
          : pans[0]?.id ?? null;

      let nextStep = prev.step;
      if (validLocId && validPanelId && prev.step === 1) {
        nextStep = 3;
      } else if (validLocId && !validPanelId && prev.step === 1) {
        nextStep = 2;
      }

      if (
        validLocId === prev.selectedLocationId &&
        validPanelId === prev.selectedPanelId &&
        nextStep === prev.step
      ) {
        return prev;
      }

      return {
        ...prev,
        selectedLocationId: validLocId,
        selectedPanelId: validPanelId,
        step: nextStep
      };
    });
  }, [locationsQuery.data, panelsQuery.data]);

  if (locationsQuery.isLoading || panelsQuery.isLoading) {
    return <State>Loading your saved configuration…</State>;
  }

  if (locationsQuery.isError || panelsQuery.isError) {
    return <State tone="danger">We couldn't load your existing setup. Please refresh and try again.</State>;
  }

  const locations = locationsQuery.data || [];
  const panels = panelsQuery.data || [];
  const activeLocation = locations.find((l) => l.id === draft.selectedLocationId) || null;
  const activePanel = panels.find((p) => p.id === draft.selectedPanelId) || null;

  async function saveLocation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setStatus("");

    const latRaw = draft.locationForm.latitude.trim();
    const lonRaw = draft.locationForm.longitude.trim();
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (draft.locationForm.name.trim().length < 2) {
      setError("Location name must be at least 2 characters.");
      return;
    }
    if (!latRaw || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError("Latitude must be a finite number between -90 and 90.");
      return;
    }
    if (!lonRaw || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setError("Longitude must be a finite number between -180 and 180.");
      return;
    }
    if (!isValidIanaTimezone(draft.locationForm.timezone)) {
      setError("Please enter a valid IANA timezone (for example, Asia/Kolkata).");
      return;
    }

    setSubmitting(true);
    try {
      const created = unwrap<Location>(
        await api.post("/api/locations", {
          name: draft.locationForm.name.trim(),
          city: draft.locationForm.city.trim() || null,
          country: draft.locationForm.country.trim() || null,
          latitude: lat,
          longitude: lon,
          timezone: draft.locationForm.timezone.trim()
        })
      );
      await queryClient.invalidateQueries({ queryKey: ["locations", user?.id] });
      setDraft((prev) => ({
        ...prev,
        selectedLocationId: created.id,
        step: prev.selectedPanelId ? 3 : 2
      }));
      setStatus(`Saved location "${created.name}".`);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, "Check the location fields and try again."));
    } finally {
      setSubmitting(false);
    }
  }

  async function savePanel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setStatus("");

    const capacityKw = Number(draft.panelForm.capacityKw);
    const efficiency = Number(draft.panelForm.efficiency);
    const tiltAngle = Number(draft.panelForm.tiltAngle);
    const azimuthAngle = Number(draft.panelForm.azimuthAngle);

    if (draft.panelForm.name.trim().length < 2) {
      setError("Panel name must be at least 2 characters.");
      return;
    }
    if (!Number.isFinite(capacityKw) || capacityKw <= 0) {
      setError("Capacity (kW) must be greater than 0.");
      return;
    }
    if (!Number.isFinite(efficiency) || efficiency <= 0 || efficiency > 1) {
      setError("Efficiency must be between 0.01 and 1.00.");
      return;
    }
    if (!Number.isFinite(tiltAngle) || tiltAngle < 0 || tiltAngle > 90) {
      setError("Tilt angle must be between 0° and 90°.");
      return;
    }
    if (!Number.isFinite(azimuthAngle) || azimuthAngle < 0 || azimuthAngle >= 360) {
      setError("Azimuth angle must be between 0° and 359°.");
      return;
    }

    setSubmitting(true);
    try {
      const created = unwrap<Panel>(
        await api.post("/api/panels", {
          name: draft.panelForm.name.trim(),
          panelType: draft.panelForm.panelType.trim(),
          capacityKw,
          efficiency,
          tiltAngle,
          azimuthAngle
        })
      );
      await queryClient.invalidateQueries({ queryKey: ["panels", user?.id] });
      setDraft((prev) => ({
        ...prev,
        selectedPanelId: created.id,
        step: 3
      }));
      setStatus(`Saved panel "${created.name}". Ready to generate your forecast.`);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, "We couldn't save your solar panel. Please check the fields."));
    } finally {
      setSubmitting(false);
    }
  }

  async function generateForecast(mode: "today" | "five-day") {
    if (submitting) return;
    if (!draft.selectedLocationId || !draft.selectedPanelId) {
      setError("Please select both a saved location and a saved panel first.");
      return;
    }
    setError("");
    setStatus("");
    setSubmitting(true);
    try {
      const endpoint =
        mode === "five-day" ? "/api/forecasts/generate-five-day" : "/api/forecasts/generate";
      await api.post(endpoint, {
        locationId: draft.selectedLocationId,
        solarPanelId: draft.selectedPanelId
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["summary", user?.id] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-forecast", user?.id] }),
        queryClient.invalidateQueries({ queryKey: ["forecasts", user?.id] })
      ]);
      navigate("/dashboard");
    } catch (err: unknown) {
      setError(
        extractApiErrorMessage(
          err,
          "Forecast generation failed. Your location and panel remain saved—you can retry without re-entering them."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Set up your SolarIQ system"
        detail="Configure your site coordinates and solar array. Saved records persist automatically across page reloads."
        actions={<Badge tone="blue">Step {draft.step} of 3</Badge>}
      />

      <nav aria-label="Setup steps" className="mb-6 grid grid-cols-3 gap-3">
        {STEPS.map(({ id, label, icon: Icon }) => {
          const isCurrent = draft.step === id;
          const isCompleted = draft.step > id;
          return (
            <button
              key={id}
              type="button"
              disabled={submitting}
              onClick={() => {
                if (id === 1 || (id === 2 && locations.length > 0) || (id === 3 && locations.length > 0 && panels.length > 0)) {
                  setDraft((prev) => ({ ...prev, step: id }));
                }
              }}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-semibold transition sm:text-sm ${
                isCurrent
                  ? "border-primary bg-blue-50 text-blue-800 shadow-sm"
                  : isCompleted
                    ? "border-emerald-200 bg-emerald-50/60 text-success"
                    : "border-border bg-surface text-muted"
              }`}
            >
              <span
                className={`inline-grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  isCurrent
                    ? "bg-primary text-white"
                    : isCompleted
                      ? "bg-success text-white"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : id}
              </span>
              <span className="flex items-center gap-1.5 truncate">
                <Icon className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {status && (
        <div className="mb-4">
          <AlertBanner tone="success">
            <span role="status">{status}</span>
          </AlertBanner>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <AlertBanner tone="danger">
            <span role="alert">{error}</span>
          </AlertBanner>
        </div>
      )}

      {draft.step === 1 && (
        <div className="space-y-5">
          {locations.length > 0 && (
            <Card>
              <h2 className="text-base font-semibold text-ink">Use an existing location</h2>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="field min-w-[240px] flex-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Saved location
                  </span>
                  <select
                    value={draft.selectedLocationId ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, selectedLocationId: Number(e.target.value) }))
                    }
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.latitude}, {loc.longitude} · {loc.timezone})
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      step: prev.selectedPanelId ? 3 : 2
                    }))
                  }
                >
                  Continue with selected location
                </Button>
              </div>
            </Card>
          )}

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">Add a new location</h2>
              <span className="text-xs text-muted">Manual coordinates (no geocoding service)</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted">Quick-fill preset:</span>
              {PRESET_COORDINATES.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: {
                        name: prev.locationForm.name || `${preset.city} Site`,
                        city: preset.city,
                        country: preset.country,
                        latitude: preset.lat,
                        longitude: preset.lon,
                        timezone: preset.tz
                      }
                    }))
                  }
                  className="rounded-full border border-border bg-canvas px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-primary hover:bg-blue-50 hover:text-primary"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(e) => void saveLocation(e)}>
              <label className="field sm:col-span-2">
                <span className="text-sm font-semibold text-ink">Location name</span>
                <input
                  name="name"
                  placeholder="Home roof"
                  required
                  minLength={2}
                  value={draft.locationForm.name}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, name: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">City</span>
                <input
                  name="city"
                  value={draft.locationForm.city}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, city: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Country</span>
                <input
                  name="country"
                  value={draft.locationForm.country}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, country: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Latitude (-90 to 90)</span>
                <input
                  name="latitude"
                  type="number"
                  step="any"
                  required
                  value={draft.locationForm.latitude}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, latitude: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Longitude (-180 to 180)</span>
                <input
                  name="longitude"
                  type="number"
                  step="any"
                  required
                  value={draft.locationForm.longitude}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, longitude: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field sm:col-span-2">
                <span className="text-sm font-semibold text-ink">Timezone (IANA)</span>
                <input
                  name="timezone"
                  placeholder="Asia/Kolkata"
                  required
                  value={draft.locationForm.timezone}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      locationForm: { ...prev.locationForm, timezone: e.target.value }
                    }))
                  }
                />
              </label>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{submitting ? "Saving location…" : "Save location & continue"}</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {draft.step === 2 && (
        <div className="space-y-5">
          {panels.length > 0 && (
            <Card>
              <h2 className="text-base font-semibold text-ink">Use an existing solar panel</h2>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="field min-w-[240px] flex-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Saved panel
                  </span>
                  <select
                    value={draft.selectedPanelId ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, selectedPanelId: Number(e.target.value) }))
                    }
                  >
                    {panels.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.capacityKw} kW · tilt {p.tiltAngle}° · azimuth {p.azimuthAngle}°)
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="button" onClick={() => setDraft((prev) => ({ ...prev, step: 3 }))}>
                  Continue to review
                </Button>
              </div>
            </Card>
          )}

          <Card>
            <h2 className="text-lg font-semibold text-ink">Add a solar panel array</h2>
            <p className="mt-1 text-sm text-muted">
              Selected location: <strong className="text-ink">{activeLocation?.name || "None"}</strong>
            </p>
            <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(e) => void savePanel(e)}>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Panel name</span>
                <input
                  name="name"
                  placeholder="Main array"
                  required
                  minLength={2}
                  value={draft.panelForm.name}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, name: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Panel type</span>
                <input
                  name="panelType"
                  required
                  value={draft.panelForm.panelType}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, panelType: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">Rated capacity (kW)</span>
                <input
                  name="capacityKw"
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={draft.panelForm.capacityKw}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, capacityKw: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">
                  Efficiency (0–1, informational)
                </span>
                <input
                  name="efficiency"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1"
                  required
                  value={draft.panelForm.efficiency}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, efficiency: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">
                  Tilt angle: {draft.panelForm.tiltAngle}°
                </span>
                <input
                  name="tiltAngle"
                  type="number"
                  step="any"
                  min="0"
                  max="90"
                  required
                  value={draft.panelForm.tiltAngle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, tiltAngle: e.target.value }
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="text-sm font-semibold text-ink">
                  Azimuth (0–359°; south = 180)
                </span>
                <input
                  name="azimuthAngle"
                  type="number"
                  step="any"
                  min="0"
                  max="359.99"
                  required
                  value={draft.panelForm.azimuthAngle}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      panelForm: { ...prev.panelForm, azimuthAngle: e.target.value }
                    }))
                  }
                />
              </label>
              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <Button
                  secondary
                  type="button"
                  disabled={submitting}
                  onClick={() => setDraft((prev) => ({ ...prev, step: 1 }))}
                >
                  Back to location
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{submitting ? "Saving panel…" : "Save panel & review"}</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {draft.step === 3 && (
        <Card>
          <h2 className="text-lg font-semibold text-ink">Review &amp; generate forecast</h2>
          <p className="mt-1 text-sm text-muted">
            Your configuration is saved. Generate today's estimate or a 5-day OpenWeatherMap
            forecast. If weather retrieval fails, retry below without creating duplicate records.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="field">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Saved location
              </span>
              <select
                value={draft.selectedLocationId ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, selectedLocationId: Number(e.target.value) }))
                }
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.latitude}, {loc.longitude})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Saved solar panel
              </span>
              <select
                value={draft.selectedPanelId ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, selectedPanelId: Number(e.target.value) }))
                }
              >
                {panels.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.capacityKw} kW)
                  </option>
                ))}
              </select>
            </label>
          </div>

          {activeLocation && activePanel && (
            <dl className="mt-5 grid gap-3 rounded-xl border border-border bg-canvas p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Coordinates &amp; timezone
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {activeLocation.latitude}, {activeLocation.longitude} ({activeLocation.timezone})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Array geometry
                </dt>
                <dd className="mt-1 font-semibold text-ink">
                  {activePanel.capacityKw} kW · Tilt {activePanel.tiltAngle}° · Azimuth{" "}
                  {activePanel.azimuthAngle}°
                </dd>
              </div>
            </dl>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={submitting || !activeLocation || !activePanel}
              onClick={() => void generateForecast("today")}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? "Generating…"
                  : error
                    ? "Retry today's forecast"
                    : "Generate today's forecast"}
              </span>
            </Button>
            <Button
              type="button"
              secondary
              disabled={submitting || !activeLocation || !activePanel}
              onClick={() => void generateForecast("five-day")}
            >
              {submitting ? "Generating…" : "Generate 5-day forecast"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => setDraft((prev) => ({ ...prev, step: 2 }))}
            >
              Add / change panel
            </Button>
            <Link to="/dashboard" className="button-ghost">
              Go to Dashboard
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
