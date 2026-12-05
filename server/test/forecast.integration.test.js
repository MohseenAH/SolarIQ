import axios from "axios";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { resolveLocalDate } from "../src/services/forecast-engine.js";
import { clearWeatherMemoryCaches } from "../src/services/weather-service.js";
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
  return json.data.accessToken;
}

describe("forecast persistence, ownership isolation, coordinate invalidation, and 5-day OWM", () => {
  beforeAll(async () => {
    await setupIsolatedTestDb();
    env.weatherApiKey = "test-integration-owm-key";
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
    clearWeatherMemoryCaches();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await teardownIsolatedTestDb();
  });

  it("isolates users A and B, invalidates weather on coordinate edit, and persists immutable inputs", async () => {
    const tokenA = await registerUser("User A", "a@example.com");
    const tokenB = await registerUser("User B", "b@example.com");

    // Blank latitude must be rejected rather than coerced to 0
    const badLoc = await fetch(`${baseUrl}/api/locations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: "Bad", latitude: "", longitude: "77.2", timezone: "Asia/Kolkata" })
    });
    expect(badLoc.status).toBe(400);

    const locRes = await fetch(`${baseUrl}/api/locations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: "Delhi Roof",
        latitude: 28.6139,
        longitude: 77.209,
        timezone: "Asia/Kolkata"
      })
    });
    const locA = (await locRes.json()).data;

    const panelRes = await fetch(`${baseUrl}/api/panels`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: "Array 1",
        capacityKw: 5,
        panelType: "Monocrystalline",
        efficiency: 0.2,
        tiltAngle: 20,
        azimuthAngle: 180
      })
    });
    const panelA = (await panelRes.json()).data;

    // User B cannot access or generate with User A resources
    const bGet = await fetch(`${baseUrl}/api/locations/${locA.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    expect(bGet.status).toBe(404);

    const bGen = await fetch(`${baseUrl}/api/forecasts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ locationId: locA.id, solarPanelId: panelA.id })
    });
    expect(bGen.status).toBe(404);

    // Mock OpenWeatherMap current + 5-day endpoints
    const axiosSpy = vi.spyOn(axios, "get").mockImplementation(async (url) => {
      if (url.includes("/weather")) {
        return {
          data: {
            dt: Math.floor(Date.now() / 1000),
            main: { temp: 28, humidity: 45 },
            clouds: { all: 10 },
            wind: { speed: 2.5 },
            weather: [{ description: "clear sky" }]
          }
        };
      }
      const nowSec = Math.floor(Date.now() / 1000);
      return {
        data: {
          list: [1, 2, 3, 4].map((dayOffset) => ({
            dt: nowSec + dayOffset * 86_400,
            main: { temp: 26 + dayOffset, humidity: 40 },
            clouds: { all: 15 * dayOffset },
            wind: { speed: 3 },
            weather: [{ description: "few clouds" }]
          }))
        }
      };
    });

    const genRes = await fetch(`${baseUrl}/api/forecasts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ locationId: locA.id, solarPanelId: panelA.id })
    });
    expect(genRes.status).toBe(201);
    const forecast1 = (await genRes.json()).data;
    expect(forecast1.factors.panelInput.capacityKw).toBe(5);
    expect(forecast1.factors.weatherInput.source).toBe("openweathermap-current");
    expect(axiosSpy).toHaveBeenCalledTimes(1);

    // Editing location coordinates invalidates weather cache and forces fresh fetch
    await fetch(`${baseUrl}/api/locations/${locA.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: "Sydney Roof",
        latitude: -33.8688,
        longitude: 151.2093,
        timezone: "Australia/Sydney"
      })
    });

    const fiveDayRes = await fetch(`${baseUrl}/api/forecasts/generate-five-day`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ locationId: locA.id, solarPanelId: panelA.id })
    });
    expect(fiveDayRes.status).toBe(201);
    const fiveDayBody = (await fiveDayRes.json()).data;
    expect(fiveDayBody.generated.length).toBeGreaterThanOrEqual(2);
    expect(axiosSpy).toHaveBeenCalledTimes(3);

    // Original historical forecast retains its immutable original snapshot inputs
    const storedOriginal = await fetch(`${baseUrl}/api/forecasts/${forecast1.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const replayed = (await storedOriginal.json()).data;
    expect(replayed.factors.locationInput.latitude).toBeCloseTo(28.6139, 4);

    // Past forecast date rejected with 400
    const pastRes = await fetch(`${baseUrl}/api/forecasts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        locationId: locA.id,
        solarPanelId: panelA.id,
        forecastDate: "2020-01-01"
      })
    });
    expect(pastRes.status).toBe(400);

    // Panel referenced by forecasts returns 409 on delete
    const delPanel = await fetch(`${baseUrl}/api/panels/${panelA.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    expect(delPanel.status).toBe(409);

    // Local date check
    expect(fiveDayBody.localToday).toBe(resolveLocalDate("Australia/Sydney"));
  });
});
