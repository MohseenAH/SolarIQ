import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AlertBanner, Button, Card, PageHeader, State } from "../components/ui";
import { useAuth } from "../features/auth/use-auth";
import { api, unwrap } from "../services/api";
import { extractApiErrorMessage, type Location, type Panel, type User } from "../types/api";

export function SettingsPage() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [locationSaving, setLocationSaving] = useState(false);
  const [panelSaving, setPanelSaving] = useState(false);

  const [profileName, setProfileName] = useState(user?.name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [selectedLocId, setSelectedLocId] = useState<number | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<number | null>(null);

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

  useEffect(() => {
    if (user?.name) setProfileName(user.name);
  }, [user?.name]);

  useEffect(() => {
    if (locations.data?.length && !locations.data.some((l) => l.id === selectedLocId)) {
      setSelectedLocId(locations.data[0].id);
    }
  }, [locations.data, selectedLocId]);

  useEffect(() => {
    if (panels.data?.length && !panels.data.some((p) => p.id === selectedPanelId)) {
      setSelectedPanelId(panels.data[0].id);
    }
  }, [panels.data, selectedPanelId]);

  if (locations.isLoading || panels.isLoading) {
    return <State>Loading your settings…</State>;
  }

  if (locations.isError || panels.isError) {
    return <State tone="danger">We couldn&apos;t load your configurations. Please refresh and try again.</State>;
  }

  const activeLoc = locations.data?.find((l) => l.id === selectedLocId) || null;
  const activePanel = panels.data?.find((p) => p.id === selectedPanelId) || null;

  async function handleUpdateProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");

    const trimmedName = profileName.trim();
    if (trimmedName.length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    if (newPassword.length > 0 && newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword.length > 0 && !currentPassword) {
      setError("Current password is required to set a new password.");
      return;
    }

    setProfileSaving(true);
    try {
      const payload: { name: string; currentPassword?: string; password?: string } = {
        name: trimmedName
      };
      if (newPassword.length > 0) {
        payload.currentPassword = currentPassword;
        payload.password = newPassword;
      }

      const updated = unwrap<User & { passwordChanged?: boolean }>(
        await api.put("/api/users/me", payload)
      );
      updateUser({ id: updated.id, name: updated.name, email: updated.email });
      setCurrentPassword("");
      setNewPassword("");

      if (updated.passwordChanged) {
        await logout();
        navigate("/login", { replace: true });
        return;
      }

      setMessage("Profile saved.");
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, "We couldn't save your profile."));
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleUpdateLocation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activeLoc) return;
    setMessage("");
    setError("");
    setLocationSaving(true);
    try {
      const form = new FormData(e.currentTarget);
      await api.put(`/api/locations/${activeLoc.id}`, {
        name: String(form.get("name") || "").trim(),
        city: String(form.get("city") || "").trim() || null,
        country: String(form.get("country") || "").trim() || null,
        latitude: String(form.get("latitude") ?? "").trim(),
        longitude: String(form.get("longitude") ?? "").trim(),
        timezone: String(form.get("timezone") || "").trim()
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["locations", user?.id] }),
        client.invalidateQueries({ queryKey: ["dashboard-forecast", user?.id] })
      ]);
      setMessage("Location saved.");
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, "We couldn't save this location."));
    } finally {
      setLocationSaving(false);
    }
  }

  async function handleUpdatePanel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activePanel) return;
    setMessage("");
    setError("");
    setPanelSaving(true);
    try {
      const form = new FormData(e.currentTarget);
      await api.put(`/api/panels/${activePanel.id}`, {
        name: String(form.get("name") || "").trim(),
        panelType: String(form.get("panelType") || "").trim(),
        capacityKw: String(form.get("capacityKw") ?? "").trim(),
        efficiency: String(form.get("efficiency") ?? "").trim(),
        tiltAngle: String(form.get("tiltAngle") ?? "").trim(),
        azimuthAngle: String(form.get("azimuthAngle") ?? "").trim()
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["panels", user?.id] }),
        client.invalidateQueries({ queryKey: ["dashboard-forecast", user?.id] })
      ]);
      setMessage("Panel configuration saved.");
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, "We couldn't save this panel configuration."));
    } finally {
      setPanelSaving(false);
    }
  }

  async function handleDeleteResource(kind: "locations" | "panels", id: number, label: string) {
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    setMessage("");
    setError("");
    try {
      await api.delete(`/api/${kind}/${id}`);
      await Promise.all([
        client.invalidateQueries({ queryKey: [kind, user?.id] }),
        client.invalidateQueries({ queryKey: ["dashboard-forecast", user?.id] })
      ]);
      setMessage(`Deleted "${label}".`);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, `Could not delete "${label}".`));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" detail="Manage your account, locations, and solar panels." />

      {message && (
        <AlertBanner tone="success">
          <span role="status">{message}</span>
        </AlertBanner>
      )}
      {error && (
        <AlertBanner tone="danger">
          <span role="alert">{error}</span>
        </AlertBanner>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold text-ink">Profile &amp; password</h2>
          <form className="mt-4 space-y-4" onSubmit={(e) => void handleUpdateProfile(e)}>
            <label className="field block">
              <span className="text-sm font-semibold text-ink">Name</span>
              <input
                name="name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
                minLength={2}
                maxLength={120}
              />
            </label>
            <label className="field block">
              <span className="text-sm font-semibold text-ink">Email</span>
              <input value={user?.email || ""} disabled />
            </label>
            <div className="field">
              <label htmlFor="settings-current-pw" className="block text-sm font-semibold text-ink">
                Current password (required only when changing password)
              </label>
              <div className="relative">
                <input
                  id="settings-current-pw"
                  name="currentPassword"
                  type={showCurrentPassword ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="settings-new-pw" className="block text-sm font-semibold text-ink">
                New password (optional)
              </label>
              <div className="relative">
                <input
                  id="settings-new-pw"
                  name="password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <p className="text-xs text-muted">
              Changing your password revokes your refresh session and requires signing in again.
            </p>
            <Button type="submit" disabled={profileSaving}>
              {profileSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{profileSaving ? "Saving…" : "Save profile"}</span>
            </Button>
          </form>
        </Card>

        {activeLoc && (
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Location</h2>
              {(locations.data?.length ?? 0) > 1 && (
                <select
                  aria-label="Select location to edit"
                  className="max-w-[200px]"
                  value={activeLoc.id}
                  onChange={(e) => setSelectedLocId(Number(e.target.value))}
                >
                  {locations.data!.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <form
              key={activeLoc.id}
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => void handleUpdateLocation(e)}
            >
              {(
                [
                  ["name", "Name", true],
                  ["city", "City", false],
                  ["country", "Country", false],
                  ["latitude", "Latitude", true],
                  ["longitude", "Longitude", true],
                  ["timezone", "Timezone", true]
                ] as const
              ).map(([key, label, isRequired]) => {
                const rawVal = activeLoc[key];
                return (
                  <label className="field" key={key}>
                    <span className="text-sm font-semibold text-ink">{label}</span>
                    <input
                      name={key}
                      defaultValue={rawVal === null || rawVal === undefined ? "" : String(rawVal)}
                      required={isRequired}
                    />
                  </label>
                );
              })}
              <div className="flex flex-wrap gap-3 pt-1 sm:col-span-2">
                <Button type="submit" disabled={locationSaving}>
                  {locationSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{locationSaving ? "Saving…" : "Save location"}</span>
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() =>
                    void handleDeleteResource("locations", activeLoc.id, activeLoc.name)
                  }
                >
                  Delete location
                </Button>
              </div>
            </form>
          </Card>
        )}

        {activePanel && (
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Panel configuration</h2>
              {(panels.data?.length ?? 0) > 1 && (
                <select
                  aria-label="Select panel to edit"
                  className="max-w-[200px]"
                  value={activePanel.id}
                  onChange={(e) => setSelectedPanelId(Number(e.target.value))}
                >
                  {panels.data!.map((pan) => (
                    <option key={pan.id} value={pan.id}>
                      {pan.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <form
              key={activePanel.id}
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => void handleUpdatePanel(e)}
            >
              {(
                [
                  ["name", "Name"],
                  ["panelType", "Panel type"],
                  ["capacityKw", "Capacity (kW)"],
                  ["efficiency", "Efficiency (0–1)"],
                  ["tiltAngle", "Tilt angle (°)"],
                  ["azimuthAngle", "Azimuth angle (°)"]
                ] as const
              ).map(([key, label]) => {
                const rawVal = activePanel[key];
                return (
                  <label className="field" key={key}>
                    <span className="text-sm font-semibold text-ink">{label}</span>
                    <input
                      name={key}
                      defaultValue={rawVal === null || rawVal === undefined ? "" : String(rawVal)}
                      required
                    />
                  </label>
                );
              })}
              <div className="flex flex-wrap gap-3 pt-1 sm:col-span-2">
                <Button type="submit" disabled={panelSaving}>
                  {panelSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{panelSaving ? "Saving…" : "Save panel"}</span>
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() =>
                    void handleDeleteResource("panels", activePanel.id, activePanel.name)
                  }
                >
                  Delete panel
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
