import axios from "axios";
import { Op } from "sequelize";
import { env } from "../config/env.js";
import { WeatherSnapshot } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { resolveLocalDate } from "./forecast-engine.js";

const inFlightCurrent = new Map();
const inFlightFiveDay = new Map();
const fiveDayCache = new Map();
const coordEpochs = new Map();

function coordinateKey(location) {
  const lat = Number(location.latitude).toFixed(6);
  const lon = Number(location.longitude).toFixed(6);
  return `${location.id}:${lat},${lon}:${location.timezone}`;
}

export function bumpLocationWeatherEpoch(locationId) {
  const next = (coordEpochs.get(locationId) || 0) + 1;
  coordEpochs.set(locationId, next);
  for (const key of fiveDayCache.keys()) {
    if (key.startsWith(`${locationId}:`)) {
      fiveDayCache.delete(key);
    }
  }
  return next;
}

export function clearWeatherMemoryCaches() {
  inFlightCurrent.clear();
  inFlightFiveDay.clear();
  fiveDayCache.clear();
  coordEpochs.clear();
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function optionalFinite(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return Number(value.toFixed(2));
}

export function normalizeCurrentWeatherPayload(data) {
  const temp = data?.main?.temp;
  const clouds = data?.clouds?.all;
  if (typeof temp !== "number" || !Number.isFinite(temp) || temp < -90 || temp > 70) {
    throw new AppError(502, "WEATHER_INVALID_RESPONSE", "Weather provider returned an incomplete response.");
  }
  if (typeof clouds !== "number" || !Number.isFinite(clouds) || clouds < 0 || clouds > 100) {
    throw new AppError(502, "WEATHER_INVALID_RESPONSE", "Weather provider returned an incomplete response.");
  }

  const observationMs =
    typeof data?.dt === "number" && Number.isFinite(data.dt) && data.dt > 0
      ? data.dt * 1000
      : null;

  const conditionRaw =
    typeof data?.weather?.[0]?.description === "string" ? data.weather[0].description.trim() : "";

  return {
    temperature: Number(temp.toFixed(2)),
    cloudCover: Number(clamp(clouds, 0, 100).toFixed(2)),
    humidity: optionalFinite(data?.main?.humidity, 0, 100),
    windSpeed: optionalFinite(data?.wind?.speed, 0, 200),
    condition: conditionRaw ? conditionRaw.slice(0, 120) : null,
    observationAt: observationMs ? new Date(observationMs).toISOString() : null
  };
}

export function groupFiveDayForecastByLocalDate(payload, timezone) {
  if (!Array.isArray(payload?.list) || payload.list.length === 0) {
    throw new AppError(502, "WEATHER_INVALID_RESPONSE", "Weather provider returned no forecast intervals.");
  }

  const buckets = new Map();

  for (const item of payload.list) {
    const dt = item?.dt;
    const temp = item?.main?.temp;
    const clouds = item?.clouds?.all;
    if (
      typeof dt !== "number" ||
      !Number.isFinite(dt) ||
      dt <= 0 ||
      typeof temp !== "number" ||
      !Number.isFinite(temp) ||
      temp < -90 ||
      temp > 70 ||
      typeof clouds !== "number" ||
      !Number.isFinite(clouds) ||
      clouds < 0 ||
      clouds > 100
    ) {
      continue;
    }

    const instant = new Date(dt * 1000);
    const localDate = resolveLocalDate(timezone, instant);
    if (!buckets.has(localDate)) {
      buckets.set(localDate, {
        temps: [],
        clouds: [],
        humidities: [],
        winds: [],
        conditions: new Map(),
        timestamps: []
      });
    }
    const bucket = buckets.get(localDate);
    bucket.temps.push(temp);
    bucket.clouds.push(clamp(clouds, 0, 100));

    const humidity = optionalFinite(item?.main?.humidity, 0, 100);
    if (humidity !== null) bucket.humidities.push(humidity);

    const wind = optionalFinite(item?.wind?.speed, 0, 200);
    if (wind !== null) bucket.winds.push(wind);

    const desc =
      typeof item?.weather?.[0]?.description === "string"
        ? item.weather[0].description.trim().slice(0, 120)
        : "";
    if (desc) {
      bucket.conditions.set(desc, (bucket.conditions.get(desc) || 0) + 1);
    }
    bucket.timestamps.push(instant.toISOString());
  }

  if (buckets.size === 0) {
    throw new AppError(502, "WEATHER_INVALID_RESPONSE", "Weather provider returned unusable forecast intervals.");
  }

  const avg = (arr) => arr.reduce((sum, v) => sum + v, 0) / arr.length;
  const days = new Map();

  for (const [date, bucket] of buckets.entries()) {
    let topCondition = null;
    let topCount = 0;
    for (const [cond, count] of bucket.conditions.entries()) {
      if (count > topCount) {
        topCount = count;
        topCondition = cond;
      }
    }
    days.set(date, {
      date,
      temperature: Number(avg(bucket.temps).toFixed(2)),
      cloudCover: Number(avg(bucket.clouds).toFixed(2)),
      humidity: bucket.humidities.length ? Number(avg(bucket.humidities).toFixed(2)) : null,
      windSpeed: bucket.winds.length ? Number(avg(bucket.winds).toFixed(2)) : null,
      condition: topCondition,
      slotCount: bucket.temps.length,
      windowStart: bucket.timestamps[0],
      windowEnd: bucket.timestamps[bucket.timestamps.length - 1]
    });
  }

  return days;
}

function mapProviderError(error) {
  if (error instanceof AppError) return error;
  const status = error?.response?.status;
  if (status === 401 || status === 403) {
    return new AppError(503, "WEATHER_UNAVAILABLE", "Weather provider credentials are invalid.");
  }
  if (status === 404) {
    return new AppError(422, "INVALID_LOCATION", "The weather provider could not resolve this location.");
  }
  if (status === 429) {
    return new AppError(503, "WEATHER_RATE_LIMITED", "Weather provider rate limit reached. Try again shortly.");
  }
  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return new AppError(503, "WEATHER_TIMEOUT", "Weather provider request timed out.");
  }
  return new AppError(503, "WEATHER_UNAVAILABLE", "Weather data is temporarily unavailable.");
}

export async function invalidateLocationWeather(locationId, transaction) {
  bumpLocationWeatherEpoch(locationId);
  await WeatherSnapshot.destroy({
    where: { locationId },
    ...(transaction ? { transaction } : {})
  });
}

export async function getWeather(location, { httpClient = axios, now = () => new Date() } = {}) {
  const currentNow = now();
  const cutoff = new Date(currentNow.getTime() - env.weatherTtlMs);

  const cached = await WeatherSnapshot.findOne({
    where: { locationId: location.id, capturedAt: { [Op.gte]: cutoff } },
    order: [["capturedAt", "DESC"]]
  });
  if (cached) {
    return {
      snapshot: cached,
      temperature: Number(cached.temperature),
      cloudCover: Number(cached.cloudCover),
      humidity: cached.humidity === null || cached.humidity === undefined ? null : Number(cached.humidity),
      windSpeed: cached.windSpeed === null || cached.windSpeed === undefined ? null : Number(cached.windSpeed),
      condition: cached.condition ?? null,
      retrievedAt: new Date(cached.capturedAt).toISOString(),
      observationAt: new Date(cached.capturedAt).toISOString(),
      source: "openweathermap-current",
      isCached: true
    };
  }

  if (!env.weatherApiKey) {
    throw new AppError(503, "WEATHER_UNAVAILABLE", "Weather provider is not configured.");
  }

  const key = coordinateKey(location);
  if (inFlightCurrent.has(key)) {
    return inFlightCurrent.get(key);
  }

  const startEpoch = coordEpochs.get(location.id) || 0;
  const promise = (async () => {
    try {
      const { data } = await httpClient.get("https://api.openweathermap.org/data/2.5/weather", {
        params: {
          lat: Number(location.latitude),
          lon: Number(location.longitude),
          appid: env.weatherApiKey,
          units: "metric"
        },
        timeout: 8_000
      });

      const normalized = normalizeCurrentWeatherPayload(data);
      const retrievedAt = now();
      const latestEpoch = coordEpochs.get(location.id) || 0;

      // Do not persist snapshot if coordinates were updated while provider HTTP call was in flight.
      let snapshot = null;
      if (latestEpoch === startEpoch) {
        snapshot = await WeatherSnapshot.create({
          locationId: location.id,
          temperature: normalized.temperature,
          cloudCover: normalized.cloudCover,
          humidity: normalized.humidity,
          windSpeed: normalized.windSpeed,
          condition: normalized.condition,
          capturedAt: retrievedAt
        });
      }

      return {
        snapshot,
        temperature: normalized.temperature,
        cloudCover: normalized.cloudCover,
        humidity: normalized.humidity,
        windSpeed: normalized.windSpeed,
        condition: normalized.condition,
        retrievedAt: retrievedAt.toISOString(),
        observationAt: normalized.observationAt || retrievedAt.toISOString(),
        source: "openweathermap-current",
        isCached: false
      };
    } catch (error) {
      throw mapProviderError(error);
    } finally {
      inFlightCurrent.delete(key);
    }
  })();

  inFlightCurrent.set(key, promise);
  return promise;
}

export async function getFiveDayForecastWeather(
  location,
  { httpClient = axios, now = () => new Date() } = {}
) {
  const key = coordinateKey(location);
  const currentNow = now();
  const cached = fiveDayCache.get(key);
  if (cached && currentNow.getTime() - cached.retrievedAtMs < env.weatherTtlMs) {
    return {
      ...cached,
      isCached: true
    };
  }

  if (!env.weatherApiKey) {
    throw new AppError(503, "WEATHER_UNAVAILABLE", "Weather provider is not configured.");
  }

  if (inFlightFiveDay.has(key)) {
    return inFlightFiveDay.get(key);
  }

  const startEpoch = coordEpochs.get(location.id) || 0;
  const promise = (async () => {
    try {
      const { data } = await httpClient.get("https://api.openweathermap.org/data/2.5/forecast", {
        params: {
          lat: Number(location.latitude),
          lon: Number(location.longitude),
          appid: env.weatherApiKey,
          units: "metric"
        },
        timeout: 8_000
      });

      const days = groupFiveDayForecastByLocalDate(data, location.timezone);
      const retrievedAt = now();
      const entry = {
        days,
        retrievedAt: retrievedAt.toISOString(),
        retrievedAtMs: retrievedAt.getTime(),
        source: "openweathermap-forecast-5d",
        isCached: false
      };

      if ((coordEpochs.get(location.id) || 0) === startEpoch) {
        fiveDayCache.set(key, entry);
      }
      return entry;
    } catch (error) {
      throw mapProviderError(error);
    } finally {
      inFlightFiveDay.delete(key);
    }
  })();

  inFlightFiveDay.set(key, promise);
  return promise;
}
