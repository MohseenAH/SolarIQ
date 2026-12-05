import { Op } from "sequelize";
import { env } from "../config/env.js";
import { Forecast, Location, SolarPanel, WeatherSnapshot } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { getFiveDayForecastWeather, getWeather } from "./weather-service.js";
import { calculateSolarForecast, resolveLocalDate } from "./forecast-engine.js";

export function serializeLocation(row) {
  if (!row) return null;
  const plain = typeof row.get === "function" ? row.get({ plain: true }) : row;
  return {
    ...plain,
    latitude: Number(plain.latitude),
    longitude: Number(plain.longitude)
  };
}

export function serializePanel(row) {
  if (!row) return null;
  const plain = typeof row.get === "function" ? row.get({ plain: true }) : row;
  return {
    ...plain,
    capacityKw: Number(plain.capacityKw),
    efficiency: Number(plain.efficiency),
    tiltAngle: Number(plain.tiltAngle),
    azimuthAngle: Number(plain.azimuthAngle)
  };
}

export function serializeForecast(row) {
  if (!row) return null;
  const plain = typeof row.get === "function" ? row.get({ plain: true }) : row;
  return {
    ...plain,
    irradiance: Number(plain.irradiance),
    adjustedIrradiance: Number(plain.adjustedIrradiance),
    temperature: Number(plain.temperature),
    cloudCover: Number(plain.cloudCover),
    predictedEnergyKwh: Number(plain.predictedEnergyKwh)
  };
}

export function serializeWeather(row) {
  if (!row) return null;
  const plain = typeof row.get === "function" ? row.get({ plain: true }) : row;
  const capturedMs = new Date(plain.capturedAt).getTime();
  const ageMinutes = Math.max(0, Math.round((Date.now() - capturedMs) / 60_000));
  return {
    id: plain.id,
    locationId: plain.locationId,
    temperature: Number(plain.temperature),
    cloudCover: Number(plain.cloudCover),
    humidity: plain.humidity === null || plain.humidity === undefined ? null : Number(plain.humidity),
    windSpeed: plain.windSpeed === null || plain.windSpeed === undefined ? null : Number(plain.windSpeed),
    condition: plain.condition ?? null,
    capturedAt: new Date(plain.capturedAt).toISOString(),
    ageMinutes,
    isStale: Date.now() - capturedMs > env.weatherTtlMs
  };
}

export async function owned(Model, id, userId) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(404, "NOT_FOUND", "The requested resource was not found.");
  }
  const item = await Model.findOne({ where: { id, userId } });
  if (!item) throw new AppError(404, "NOT_FOUND", "The requested resource was not found.");
  return item;
}

function buildForecastFactors({ result, location, panel, weatherMeta }) {
  return {
    schemaVersion: 2,
    ...result.factors,
    units: {
      irradiance: "W/m2",
      irradiation: "kWh/m2",
      energy: "kWh",
      temperature: "C",
      cloudCover: "%",
      capacity: "kW"
    },
    locationInput: {
      id: location.id,
      name: location.name,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      timezone: location.timezone
    },
    panelInput: {
      id: panel.id,
      name: panel.name,
      panelType: panel.panelType,
      capacityKw: Number(panel.capacityKw),
      efficiency: Number(panel.efficiency),
      tiltAngle: Number(panel.tiltAngle),
      azimuthAngle: Number(panel.azimuthAngle)
    },
    weatherInput: weatherMeta,
    assumptions: [
      "Deterministic solar-day integration at 15-minute solar-time midpoints; no ML or measured meter output.",
      "Nameplate capacityKw already incorporates module efficiency at 1 kW/m² reference irradiance.",
      weatherMeta.source === "openweathermap-current"
        ? "Latest current-weather snapshot is applied over the local solar day."
        : "Date-specific 3-hour OpenWeatherMap forecast intervals averaged in location local time."
    ]
  };
}

async function persistForecastForDay({ userId, location, panel, targetDate, weatherData }) {
  const result = calculateSolarForecast({
    latitude: Number(location.latitude),
    longitude: Number(location.longitude),
    date: targetDate,
    temperature: weatherData.temperature,
    cloudCover: weatherData.cloudCover,
    panelCapacityKw: Number(panel.capacityKw),
    efficiency: Number(panel.efficiency),
    tiltAngle: Number(panel.tiltAngle),
    azimuthAngle: Number(panel.azimuthAngle)
  });

  const created = await Forecast.create({
    userId,
    locationId: location.id,
    solarPanelId: panel.id,
    forecastDate: targetDate,
    irradiance: result.irradiance,
    adjustedIrradiance: result.adjustedIrradiance,
    temperature: weatherData.temperature,
    cloudCover: weatherData.cloudCover,
    predictedEnergyKwh: result.predictedEnergyKwh,
    factors: buildForecastFactors({
      result,
      location,
      panel,
      weatherMeta: {
        source: weatherData.source,
        temperature: weatherData.temperature,
        cloudCover: weatherData.cloudCover,
        humidity: weatherData.humidity,
        windSpeed: weatherData.windSpeed,
        condition: weatherData.condition,
        observationAt: weatherData.observationAt,
        retrievedAt: weatherData.retrievedAt,
        isCached: weatherData.isCached,
        slotCount: weatherData.slotCount ?? null
      }
    })
  });

  return serializeForecast(created);
}

export async function createForecast(userId, input, deps = {}) {
  const [location, panel] = await Promise.all([
    owned(Location, input.locationId, userId),
    owned(SolarPanel, input.solarPanelId, userId)
  ]);

  const now = deps.now ? deps.now() : new Date();
  const localToday = resolveLocalDate(location.timezone, now);
  const targetDate = input.forecastDate || localToday;

  if (targetDate < localToday) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Past forecast dates (${targetDate}) are not supported without historical weather observations.`
    );
  }

  let weatherData;
  if (targetDate === localToday) {
    weatherData = await getWeather(location, deps.weatherOptions);
  } else {
    const fiveDay = await getFiveDayForecastWeather(location, deps.weatherOptions);
    const dayWeather = fiveDay.days.get(targetDate);
    if (!dayWeather) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        `Forecast date ${targetDate} is outside the 5-day OpenWeatherMap forecast window for ${location.timezone}.`
      );
    }
    weatherData = {
      temperature: dayWeather.temperature,
      cloudCover: dayWeather.cloudCover,
      humidity: dayWeather.humidity,
      windSpeed: dayWeather.windSpeed,
      condition: dayWeather.condition,
      observationAt: dayWeather.windowStart,
      retrievedAt: fiveDay.retrievedAt,
      source: "openweathermap-forecast-5d",
      isCached: fiveDay.isCached,
      slotCount: dayWeather.slotCount
    };
  }

  return persistForecastForDay({ userId, location, panel, targetDate, weatherData });
}

export async function createFiveDayForecasts(userId, input, deps = {}) {
  const [location, panel] = await Promise.all([
    owned(Location, input.locationId, userId),
    owned(SolarPanel, input.solarPanelId, userId)
  ]);

  const now = deps.now ? deps.now() : new Date();
  const localToday = resolveLocalDate(location.timezone, now);

  const [currentWeather, fiveDay] = await Promise.all([
    getWeather(location, deps.weatherOptions),
    getFiveDayForecastWeather(location, deps.weatherOptions)
  ]);

  const generated = [];
  generated.push(
    await persistForecastForDay({
      userId,
      location,
      panel,
      targetDate: localToday,
      weatherData: currentWeather
    })
  );

  const futureDates = Array.from(fiveDay.days.keys())
    .filter((date) => date > localToday)
    .sort()
    .slice(0, 4);

  for (const date of futureDates) {
    const dayWeather = fiveDay.days.get(date);
    generated.push(
      await persistForecastForDay({
        userId,
        location,
        panel,
        targetDate: date,
        weatherData: {
          temperature: dayWeather.temperature,
          cloudCover: dayWeather.cloudCover,
          humidity: dayWeather.humidity,
          windSpeed: dayWeather.windSpeed,
          condition: dayWeather.condition,
          observationAt: dayWeather.windowStart,
          retrievedAt: fiveDay.retrievedAt,
          source: "openweathermap-forecast-5d",
          isCached: fiveDay.isCached,
          slotCount: dayWeather.slotCount
        }
      })
    );
  }

  return {
    localToday,
    generated,
    daysCovered: generated.length
  };
}

export async function listPaginatedForecasts(userId, query) {
  const where = { userId };
  if (query.locationId) where.locationId = query.locationId;
  if (query.solarPanelId) where.solarPanelId = query.solarPanelId;
  if (query.from || query.to) {
    where.forecastDate = {
      ...(query.from ? { [Op.gte]: query.from } : {}),
      ...(query.to ? { [Op.lte]: query.to } : {})
    };
  }

  const { rows, count } = await Forecast.findAndCountAll({
    where,
    order: [
      ["forecastDate", "DESC"],
      ["createdAt", "DESC"],
      ["id", "DESC"]
    ],
    limit: query.limit,
    offset: query.offset
  });

  return {
    items: rows.map(serializeForecast),
    total: count,
    limit: query.limit,
    offset: query.offset
  };
}

export async function dashboard(userId, { locationId, solarPanelId } = {}) {
  const [locationRows, panelRows] = await Promise.all([
    Location.findAll({ where: { userId }, order: [["createdAt", "ASC"], ["id", "ASC"]] }),
    SolarPanel.findAll({ where: { userId }, order: [["createdAt", "ASC"], ["id", "ASC"]] })
  ]);

  const locations = locationRows.map(serializeLocation);
  const panels = panelRows.map(serializePanel);

  let selectedLocation = locations[0] || null;
  if (locationId !== undefined) {
    selectedLocation = locations.find((loc) => loc.id === locationId) || null;
    if (!selectedLocation) {
      throw new AppError(404, "NOT_FOUND", "Selected location was not found.");
    }
  }

  let selectedPanel = panels[0] || null;
  if (solarPanelId !== undefined) {
    selectedPanel = panels.find((p) => p.id === solarPanelId) || null;
    if (!selectedPanel) {
      throw new AppError(404, "NOT_FOUND", "Selected solar panel was not found.");
    }
  }

  const forecastWhere = {
    userId,
    ...(selectedLocation ? { locationId: selectedLocation.id } : {}),
    ...(selectedPanel ? { solarPanelId: selectedPanel.id } : {})
  };

  const [forecastRows, totalForecastCount, latestWeather] = await Promise.all([
    Forecast.findAll({
      where: forecastWhere,
      order: [
        ["forecastDate", "DESC"],
        ["createdAt", "DESC"],
        ["id", "DESC"]
      ],
      limit: 120
    }),
    Forecast.count({ where: forecastWhere }),
    selectedLocation
      ? WeatherSnapshot.findOne({
          where: { locationId: selectedLocation.id },
          order: [["capturedAt", "DESC"]]
        })
      : Promise.resolve(null)
  ]);

  const serializedAll = forecastRows.map(serializeForecast);

  // Deduplicate to the latest run per local forecastDate so recalculations do not inflate daily totals.
  const latestByDate = new Map();
  for (const row of serializedAll) {
    if (!latestByDate.has(row.forecastDate)) {
      latestByDate.set(row.forecastDate, row);
    }
  }
  const uniqueDaysDesc = Array.from(latestByDate.values());
  const localToday = selectedLocation ? resolveLocalDate(selectedLocation.timezone) : null;
  const todayForecast = localToday
    ? uniqueDaysDesc.find((row) => row.forecastDate === localToday) || null
    : null;

  const recentDailySeries = uniqueDaysDesc.slice(0, 14).reverse();
  const avgEnergy = uniqueDaysDesc.length
    ? Number(
        (
          uniqueDaysDesc.reduce((sum, row) => sum + row.predictedEnergyKwh, 0) /
          uniqueDaysDesc.length
        ).toFixed(3)
      )
    : null;
  const recentWindow = uniqueDaysDesc.slice(0, 7);
  const windowTotalKwh = recentWindow.length
    ? Number(recentWindow.reduce((sum, row) => sum + row.predictedEnergyKwh, 0).toFixed(3))
    : 0;

  return {
    selectedLocationId: selectedLocation?.id ?? null,
    selectedPanelId: selectedPanel?.id ?? null,
    localToday,
    summary: {
      todayProductionKwh: todayForecast ? todayForecast.predictedEnergyKwh : null,
      averageProductionKwh: avgEnergy,
      windowTotalKwh,
      coveredDaysCount: uniqueDaysDesc.length,
      recentWindowDays: recentWindow.length,
      panelCapacityKw: selectedPanel
        ? selectedPanel.capacityKw
        : panels.reduce((sum, p) => sum + p.capacityKw, 0),
      totalInstalledCapacityKw: Number(
        panels.reduce((sum, p) => sum + p.capacityKw, 0).toFixed(3)
      ),
      forecastCount: totalForecastCount
    },
    forecast: todayForecast || uniqueDaysDesc[0] || null,
    energy: recentDailySeries,
    weather: serializeWeather(latestWeather),
    locations,
    panels,
    recentForecasts: uniqueDaysDesc.slice(0, 8)
  };
}
