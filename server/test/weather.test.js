import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/models/index.js", () => ({
  WeatherSnapshot: {
    findOne: vi.fn(),
    create: vi.fn(),
    destroy: vi.fn()
  }
}));

import { env } from "../src/config/env.js";
import { WeatherSnapshot } from "../src/models/index.js";
import {
  clearWeatherMemoryCaches,
  getFiveDayForecastWeather,
  getWeather,
  groupFiveDayForecastByLocalDate,
  invalidateLocationWeather
} from "../src/services/weather-service.js";

const location = {
  id: 42,
  latitude: 28.6139,
  longitude: 77.209,
  timezone: "Asia/Kolkata"
};

describe("weather service cache, coalescing, normalization, and 5-day grouping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearWeatherMemoryCaches();
    env.weatherApiKey = "test-owm-key";
    env.weatherTtlMs = 20 * 60_000;
  });

  it("returns fresh cached snapshot without calling provider (0 external calls)", async () => {
    const capturedAt = new Date("2026-11-30T10:00:00Z");
    WeatherSnapshot.findOne.mockResolvedValue({
      id: 1,
      locationId: 42,
      temperature: "27.50",
      cloudCover: "15.00",
      humidity: null,
      windSpeed: null,
      condition: "few clouds",
      capturedAt
    });
    const httpClient = { get: vi.fn() };

    const result = await getWeather(location, {
      httpClient,
      now: () => new Date("2026-11-30T10:10:00Z")
    });

    expect(httpClient.get).not.toHaveBeenCalled();
    expect(result.isCached).toBe(true);
    expect(result.temperature).toBe(27.5);
    expect(result.humidity).toBeNull();
    expect(result.windSpeed).toBeNull();
  });

  it("coalesces concurrent cache misses for the same location into 1 provider call", async () => {
    WeatherSnapshot.findOne.mockResolvedValue(null);
    WeatherSnapshot.create.mockImplementation(async (row) => ({ id: 9, ...row }));

    let resolveHttp;
    const httpClient = {
      get: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveHttp = resolve;
          })
      )
    };

    const p1 = getWeather(location, { httpClient });
    const p2 = getWeather(location, { httpClient });
    await vi.waitFor(() => expect(httpClient.get).toHaveBeenCalledTimes(1));

    resolveHttp({
      data: {
        dt: 1764496800,
        main: { temp: 29.2 },
        clouds: { all: 20 },
        weather: [{ description: "scattered clouds" }]
      }
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(httpClient.get).toHaveBeenCalledTimes(1);
    expect(r1.temperature).toBe(29.2);
    expect(r2.temperature).toBe(29.2);
    expect(r1.humidity).toBeNull();
    expect(r1.windSpeed).toBeNull();
  });

  it("invalidates cached snapshots and aborts stale-epoch writes on coordinate update", async () => {
    WeatherSnapshot.findOne.mockResolvedValue(null);
    WeatherSnapshot.destroy.mockResolvedValue(1);
    WeatherSnapshot.create.mockImplementation(async (row) => ({ id: 10, ...row }));

    let resolveHttp;
    const httpClient = {
      get: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveHttp = resolve;
          })
      )
    };

    const inflight = getWeather(location, { httpClient });
    await vi.waitFor(() => expect(httpClient.get).toHaveBeenCalledTimes(1));
    await invalidateLocationWeather(location.id);

    resolveHttp({
      data: {
        dt: 1764496800,
        main: { temp: 25, humidity: 50 },
        clouds: { all: 10 },
        wind: { speed: 3.1 }
      }
    });

    const res = await inflight;
    expect(WeatherSnapshot.destroy).toHaveBeenCalledWith({ where: { locationId: 42 } });
    expect(WeatherSnapshot.create).not.toHaveBeenCalled();
    expect(res.snapshot).toBeNull();
  });

  it("maps provider 401, 429, timeout, and malformed payloads safely", async () => {
    WeatherSnapshot.findOne.mockResolvedValue(null);

    await expect(
      getWeather(location, {
        httpClient: { get: vi.fn().mockRejectedValue({ response: { status: 401 } }) }
      })
    ).rejects.toMatchObject({ status: 503, code: "WEATHER_UNAVAILABLE" });

    await expect(
      getWeather(location, {
        httpClient: { get: vi.fn().mockRejectedValue({ response: { status: 429 } }) }
      })
    ).rejects.toMatchObject({ status: 503, code: "WEATHER_RATE_LIMITED" });

    await expect(
      getWeather(location, {
        httpClient: { get: vi.fn().mockRejectedValue({ code: "ECONNABORTED" }) }
      })
    ).rejects.toMatchObject({ status: 503, code: "WEATHER_TIMEOUT" });

    await expect(
      getWeather(location, {
        httpClient: { get: vi.fn().mockResolvedValue({ data: { main: {}, clouds: {} } }) }
      })
    ).rejects.toMatchObject({ status: 502, code: "WEATHER_INVALID_RESPONSE" });
  });

  it("groups OpenWeatherMap 5-day/3-hour forecast slots by IANA local date, never UTC", async () => {
    // 2026-11-30T20:00:00Z is 2026-12-01 01:30 in Asia/Kolkata (+05:30)
    const ts1 = Math.floor(Date.parse("2026-11-30T20:00:00Z") / 1000);
    const ts2 = Math.floor(Date.parse("2026-12-01T09:00:00Z") / 1000);
    const grouped = groupFiveDayForecastByLocalDate(
      {
        list: [
          {
            dt: ts1,
            main: { temp: 20, humidity: 60 },
            clouds: { all: 10 },
            wind: { speed: 2 },
            weather: [{ description: "clear sky" }]
          },
          {
            dt: ts2,
            main: { temp: 30, humidity: 40 },
            clouds: { all: 30 },
            wind: { speed: 4 },
            weather: [{ description: "scattered clouds" }]
          }
        ]
      },
      "Asia/Kolkata"
    );

    expect(grouped.has("2026-11-30")).toBe(false);
    expect(grouped.has("2026-12-01")).toBe(true);
    expect(grouped.get("2026-12-01")).toMatchObject({
      date: "2026-12-01",
      temperature: 25,
      cloudCover: 20,
      humidity: 50,
      windSpeed: 3,
      slotCount: 2
    });

    const httpClient = {
      get: vi.fn().mockResolvedValue({
        data: {
          list: [
            {
              dt: ts1,
              main: { temp: 24 },
              clouds: { all: 15 },
              weather: [{ description: "clear sky" }]
            }
          ]
        }
      })
    };

    const first = await getFiveDayForecastWeather(location, { httpClient });
    const second = await getFiveDayForecastWeather(location, { httpClient });
    expect(httpClient.get).toHaveBeenCalledTimes(1);
    expect(first.isCached).toBe(false);
    expect(second.isCached).toBe(true);
  });
});
