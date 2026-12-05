export const FORECAST_MODEL_VERSION = "physics-poa-solar-day-v2";
export const REFERENCE_IRRADIANCE_WM2 = 1000;
export const DEFAULT_RESIDUAL_LOSS_FACTOR = 0.86;
export const TEMPERATURE_GAMMA_PER_C = -0.004;
export const REFERENCE_CELL_TEMP_C = 25;
export const NOCT_C = 45;

const INTERVAL_MINUTES = 15;
const INTERVAL_HOURS = INTERVAL_MINUTES / 60;
const INTERVALS_PER_DAY = 24 * (60 / INTERVAL_MINUTES);

const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function assertFiniteInRange(value, name, min, max, { inclusiveMin = true, inclusiveMax = true } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number.`);
  }
  if (inclusiveMin ? value < min : value <= min) {
    throw new RangeError(`${name} must be ${inclusiveMin ? ">=" : ">"} ${min}.`);
  }
  if (inclusiveMax ? value > max : value >= max) {
    throw new RangeError(`${name} must be ${inclusiveMax ? "<=" : "<"} ${max}.`);
  }
}

export function isValidTimezone(timezone) {
  if (typeof timezone !== "string" || !timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function resolveLocalDate(timezone, now = new Date()) {
  if (!isValidTimezone(timezone)) {
    throw new RangeError("Invalid IANA timezone.");
  }
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new RangeError("Invalid date instance.");
  }
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(now);
}

export function parseCalendarDate(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new RangeError("date must be a valid YYYY-MM-DD calendar date.");
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    Number.isNaN(utc.getTime()) ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new RangeError("date must be a valid YYYY-MM-DD calendar date.");
  }
  const startOfYear = Date.UTC(year, 0, 0);
  const dayOfYear = Math.floor((utc.getTime() - startOfYear) / 86_400_000);
  return { year, month, day, dayOfYear };
}

export function calculateCloudFactor(cloudCover) {
  assertFiniteInRange(cloudCover, "cloudCover", 0, 100);
  return clamp(1 - 0.75 * Math.pow(cloudCover / 100, 3.4), 0.1, 1);
}

export function calculateTemperatureFactor({ ambientTempC, poaIrradianceWm2 = 0, cellTempC } = {}) {
  let effectiveCellTempC;
  if (cellTempC !== undefined) {
    assertFiniteInRange(cellTempC, "cellTempC", -90, 120);
    effectiveCellTempC = cellTempC;
  } else {
    assertFiniteInRange(ambientTempC, "ambientTempC", -90, 70);
    assertFiniteInRange(poaIrradianceWm2, "poaIrradianceWm2", 0, 2000);
    effectiveCellTempC = ambientTempC + ((NOCT_C - 20) / 800) * poaIrradianceWm2;
  }
  return clamp(
    1 + TEMPERATURE_GAMMA_PER_C * (effectiveCellTempC - REFERENCE_CELL_TEMP_C),
    0.7,
    1.05
  );
}

export function calculateIntervalEnergyKwh({
  poaIrradianceWm2,
  capacityKw,
  temperatureFactor = 1,
  residualLossFactor = DEFAULT_RESIDUAL_LOSS_FACTOR,
  hours = INTERVAL_HOURS
}) {
  assertFiniteInRange(poaIrradianceWm2, "poaIrradianceWm2", 0, 2000);
  assertFiniteInRange(capacityKw, "capacityKw", 0, 100_000);
  assertFiniteInRange(temperatureFactor, "temperatureFactor", 0, 1.5);
  assertFiniteInRange(residualLossFactor, "residualLossFactor", 0, 1);
  assertFiniteInRange(hours, "hours", 0, 24);

  if (poaIrradianceWm2 <= 0 || capacityKw <= 0 || hours <= 0) return 0;
  return capacityKw * (poaIrradianceWm2 / REFERENCE_IRRADIANCE_WM2) * hours * temperatureFactor * residualLossFactor;
}

export function calculatePoaEnergyKwh({
  capacityKw,
  poaIrradianceKwhM2,
  temperatureFactor = 1,
  residualLossFactor = DEFAULT_RESIDUAL_LOSS_FACTOR
}) {
  assertFiniteInRange(capacityKw, "capacityKw", 0, 100_000);
  assertFiniteInRange(poaIrradianceKwhM2, "poaIrradianceKwhM2", 0, 24);
  assertFiniteInRange(temperatureFactor, "temperatureFactor", 0, 1.5);
  assertFiniteInRange(residualLossFactor, "residualLossFactor", 0, 1);

  if (capacityKw <= 0 || poaIrradianceKwhM2 <= 0) return 0;
  return capacityKw * poaIrradianceKwhM2 * temperatureFactor * residualLossFactor;
}

/**
 * Deterministic solar-day physics model integrated over 24 hours at 15-minute
 * local solar time midpoints. Nameplate capacityKw already incorporates
 * module efficiency at 1 kW/m² reference irradiance; efficiency is validated
 * and recorded as informational metadata without rescaling capacity.
 */
export function calculateSolarForecast({
  latitude,
  longitude,
  date,
  temperature,
  cloudCover,
  panelCapacityKw,
  efficiency,
  tiltAngle,
  azimuthAngle,
  residualLossFactor = DEFAULT_RESIDUAL_LOSS_FACTOR
}) {
  assertFiniteInRange(latitude, "latitude", -90, 90);
  assertFiniteInRange(longitude, "longitude", -180, 180);
  assertFiniteInRange(temperature, "temperature", -90, 70);
  assertFiniteInRange(cloudCover, "cloudCover", 0, 100);
  assertFiniteInRange(panelCapacityKw, "panelCapacityKw", 0, 100_000);
  assertFiniteInRange(efficiency, "efficiency", 0, 1, { inclusiveMin: false });
  assertFiniteInRange(tiltAngle, "tiltAngle", 0, 90);
  assertFiniteInRange(azimuthAngle, "azimuthAngle", 0, 360, { inclusiveMax: false });
  assertFiniteInRange(residualLossFactor, "residualLossFactor", 0, 1);

  const { dayOfYear } = parseCalendarDate(date);
  const cloudFactor = calculateCloudFactor(cloudCover);

  const latRad = radians(latitude);
  const declinationDeg = 23.45 * Math.sin(radians((360 / 365) * (284 + dayOfYear)));
  const declRad = radians(declinationDeg);
  const tiltRad = radians(tiltAngle);
  const azRad = radians(azimuthAngle);

  // Panel outward normal in East-North-Up (ENU) coordinates (azimuth 0=N, 90=E, 180=S, 270=W)
  const nE = Math.sin(tiltRad) * Math.sin(azRad);
  const nN = Math.sin(tiltRad) * Math.cos(azRad);
  const nZ = Math.cos(tiltRad);
  const skyViewFactor = (1 + Math.cos(tiltRad)) / 2;

  const extraterrestrialWm2 = 1361 * (1 + 0.033 * Math.cos(radians((360 * dayOfYear) / 365)));

  let daylightHours = 0;
  let clearSkyGhiKwhM2 = 0;
  let clearSkyPoaKwhM2 = 0;
  let poaIrradiationKwhM2 = 0;
  let peakClearSkyWm2 = 0;
  let peakAdjustedPoaWm2 = 0;
  let totalEnergyKwh = 0;
  let weightedTempFactorSum = 0;

  for (let i = 0; i < INTERVALS_PER_DAY; i += 1) {
    const solarTimeHours = (i + 0.5) * INTERVAL_HOURS;
    const hourAngleRad = radians(15 * (solarTimeHours - 12));

    // Sun unit vector in ENU coordinates
    const sE = -Math.cos(declRad) * Math.sin(hourAngleRad);
    const sN = Math.cos(latRad) * Math.sin(declRad) - Math.sin(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
    const sZ = Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);

    if (sZ <= 0) {
      continue;
    }

    daylightHours += INTERVAL_HOURS;
    const elevDeg = (Math.asin(clamp(sZ, 0, 1)) * 180) / Math.PI;
    const airMass = 1 / (sZ + 0.50572 * Math.pow(elevDeg + 6.07995, -1.6364));
    const dniWm2 = extraterrestrialWm2 * Math.pow(0.7, Math.pow(airMass, 0.678));
    const dhiWm2 = 0.14 * dniWm2 * sZ;
    const ghiWm2 = dniWm2 * sZ + dhiWm2;

    const cosIncidence = Math.max(0, sE * nE + sN * nN + sZ * nZ);
    const clearSkyPoaWm2 = dniWm2 * cosIncidence + dhiWm2 * skyViewFactor;
    const poaWm2 = clearSkyPoaWm2 * cloudFactor;

    const tempFactorInterval = calculateTemperatureFactor({
      ambientTempC: temperature,
      poaIrradianceWm2: poaWm2
    });

    const intervalEnergy = calculateIntervalEnergyKwh({
      poaIrradianceWm2: poaWm2,
      capacityKw: panelCapacityKw,
      temperatureFactor: tempFactorInterval,
      residualLossFactor,
      hours: INTERVAL_HOURS
    });

    clearSkyGhiKwhM2 += (ghiWm2 * INTERVAL_HOURS) / REFERENCE_IRRADIANCE_WM2;
    clearSkyPoaKwhM2 += (clearSkyPoaWm2 * INTERVAL_HOURS) / REFERENCE_IRRADIANCE_WM2;
    poaIrradiationKwhM2 += (poaWm2 * INTERVAL_HOURS) / REFERENCE_IRRADIANCE_WM2;
    totalEnergyKwh += intervalEnergy;
    weightedTempFactorSum += tempFactorInterval * poaWm2;
    if (clearSkyPoaWm2 > peakClearSkyWm2) peakClearSkyWm2 = clearSkyPoaWm2;
    if (poaWm2 > peakAdjustedPoaWm2) peakAdjustedPoaWm2 = poaWm2;
  }

  const effectiveTemperatureFactor =
    poaIrradiationKwhM2 > 0
      ? weightedTempFactorSum / ((poaIrradiationKwhM2 * REFERENCE_IRRADIANCE_WM2) / INTERVAL_HOURS)
      : calculateTemperatureFactor({ ambientTempC: temperature, poaIrradianceWm2: 0 });

  return {
    irradiance: Number(peakClearSkyWm2.toFixed(2)),
    adjustedIrradiance: Number(peakAdjustedPoaWm2.toFixed(2)),
    poaIrradiationKwhM2: Number(poaIrradiationKwhM2.toFixed(4)),
    clearSkyGhiKwhM2: Number(clearSkyGhiKwhM2.toFixed(4)),
    clearSkyPoaKwhM2: Number(clearSkyPoaKwhM2.toFixed(4)),
    predictedEnergyKwh: Number(Math.max(0, totalEnergyKwh).toFixed(3)),
    rawPredictedEnergyKwh: Math.max(0, totalEnergyKwh),
    efficiency,
    factors: {
      modelVersion: FORECAST_MODEL_VERSION,
      model: FORECAST_MODEL_VERSION,
      integrationStepMinutes: INTERVAL_MINUTES,
      solarTimeModel: "local-solar-day-midpoint-integration",
      daylightHours: Number(daylightHours.toFixed(2)),
      cloudFactor: Number(cloudFactor.toFixed(4)),
      temperatureFactor: Number(effectiveTemperatureFactor.toFixed(4)),
      residualLossFactor,
      poaIrradiationKwhM2: Number(poaIrradiationKwhM2.toFixed(4)),
      clearSkyGhiKwhM2: Number(clearSkyGhiKwhM2.toFixed(4))
    }
  };
}
