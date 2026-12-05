import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { Forecast, Location, SolarPanel } from "../src/models/index.js";
import { resolveLocalDate } from "../src/services/forecast-engine.js";
import {
  resetIsolatedTestDb,
  setupIsolatedTestDb,
  teardownIsolatedTestDb
} from "./setup-db.js";

let server;
let baseUrl;
const origin = env.clientOrigins[0] || "http://localhost:5173";

async function registerUser(name, email) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ name, email, password: "Password123!" })
  });
  const json = await res.json();
  return json.data;
}

describe("dashboard deduplication, multi-location scoping, and paginated history", () => {
  beforeAll(async () => {
    await setupIsolatedTestDb();
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await resetIsolatedTestDb();
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await teardownIsolatedTestDb();
  });

  it("deduplicates same-day recalculations, leaves missing today unavailable, and paginates >50 rows", async () => {
    const session = await registerUser("Dash User", "dash@example.com");
    const token = session.accessToken;
    const userId = session.user.id;

    const loc1 = await Location.create({
      userId,
      name: "Site 1",
      latitude: 28.6,
      longitude: 77.2,
      timezone: "Asia/Kolkata"
    });
    const loc2 = await Location.create({
      userId,
      name: "Site 2",
      latitude: 19.07,
      longitude: 72.87,
      timezone: "Asia/Kolkata"
    });
    const panel = await SolarPanel.create({
      userId,
      name: "Main",
      capacityKw: 5,
      panelType: "Mono",
      efficiency: 0.2,
      tiltAngle: 20,
      azimuthAngle: 180
    });

    const todayStr = resolveLocalDate("Asia/Kolkata");
    const yesterday = new Date(Date.now() - 86_400_000);
    const yesterdayStr = resolveLocalDate("Asia/Kolkata", yesterday);

    // Two runs on yesterday (first 10 kWh, second 14 kWh) -> dashboard must count only latest (14 kWh), and today stays null!
    await Forecast.create({
      userId,
      locationId: loc1.id,
      solarPanelId: panel.id,
      forecastDate: yesterdayStr,
      irradiance: 800,
      adjustedIrradiance: 700,
      temperature: 25,
      cloudCover: 20,
      predictedEnergyKwh: 10,
      factors: { modelVersion: "v2" }
    });
    await Forecast.create({
      userId,
      locationId: loc1.id,
      solarPanelId: panel.id,
      forecastDate: yesterdayStr,
      irradiance: 850,
      adjustedIrradiance: 750,
      temperature: 26,
      cloudCover: 10,
      predictedEnergyKwh: 14,
      factors: { modelVersion: "v2" }
    });
    // Different location row for today must NOT leak into loc1 summary
    await Forecast.create({
      userId,
      locationId: loc2.id,
      solarPanelId: panel.id,
      forecastDate: todayStr,
      irradiance: 900,
      adjustedIrradiance: 820,
      temperature: 28,
      cloudCover: 5,
      predictedEnergyKwh: 22,
      factors: { modelVersion: "v2" }
    });

    const sumRes = await fetch(`${baseUrl}/api/dashboard/summary?locationId=${loc1.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const summary = (await sumRes.json()).data;
    expect(summary.todayProductionKwh).toBeNull();
    expect(summary.averageProductionKwh).toBe(14);
    expect(summary.coveredDaysCount).toBe(1);
    expect(summary.forecastCount).toBe(2);

    // Insert 55 rows for pagination testing
    const bulk = Array.from({ length: 55 }, (_, i) => ({
      userId,
      locationId: loc1.id,
      solarPanelId: panel.id,
      forecastDate: yesterdayStr,
      irradiance: 800,
      adjustedIrradiance: 700,
      temperature: 25,
      cloudCover: i % 50,
      predictedEnergyKwh: 12,
      factors: { run: i }
    }));
    await Forecast.bulkCreate(bulk);

    const page1 = await fetch(`${baseUrl}/api/forecasts?limit=25&offset=0&locationId=${loc1.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const p1Data = (await page1.json()).data;
    expect(p1Data.items.length).toBe(25);
    expect(p1Data.total).toBe(57);
    expect(typeof p1Data.items[0].predictedEnergyKwh).toBe("number");

    const page3 = await fetch(`${baseUrl}/api/forecasts?limit=25&offset=50&locationId=${loc1.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const p3Data = (await page3.json()).data;
    expect(p3Data.items.length).toBe(7);
  });
});
