export type SimulatedDayPoint = {
  date: string;
  simulatedEnergyKwh: number;
  simulatedCloudCover: number;
  simulatedTempC: number;
};

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic 30-day illustrative sample curve in memory from a
 * fixed seed + location/panel key using solar declination and smooth cloud/temp
 * harmonics. Never persisted and never mixed with genuine persisted forecasts.
 */
export function generateDeterministicSimulatedAnalytics({
  locationKey,
  latitude,
  capacityKw,
  referenceDate
}: {
  locationKey: string;
  latitude: number;
  capacityKw: number;
  referenceDate: string;
}): SimulatedDayPoint[] {
  const seed = hashSeed(`${locationKey}:${latitude.toFixed(2)}:${capacityKw.toFixed(2)}`);
  const phase = (seed % 360) * (Math.PI / 180);
  const baseDate = new Date(`${referenceDate}T12:00:00Z`);
  if (Number.isNaN(baseDate.getTime())) return [];

  const points: SimulatedDayPoint[] = [];
  const latRad = (latitude * Math.PI) / 180;

  for (let offset = 29; offset >= 0; offset -= 1) {
    const day = new Date(baseDate.getTime() - offset * 86_400_000);
    const dateStr = day.toISOString().slice(0, 10);
    const startOfYear = Date.UTC(day.getUTCFullYear(), 0, 0);
    const doy = Math.floor((day.getTime() - startOfYear) / 86_400_000);
    const declRad = ((23.45 * Math.sin(((360 / 365) * (284 + doy) * Math.PI) / 180)) * Math.PI) / 180;

    // Smooth deterministic seasonal daylight/elevation factor
    const cosHour = Math.max(-1, Math.min(1, -Math.tan(latRad) * Math.tan(declRad)));
    const daylightHours = (2 * Math.acos(cosHour) * 180) / Math.PI / 15;
    const noonSinElev = Math.max(
      0,
      Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad)
    );

    // Bounded smooth cloud & temperature variation (deterministic per day + seed)
    const wave = Math.sin(doy * 0.45 + phase) * 0.5 + Math.cos(doy * 0.21 + phase * 1.7) * 0.5;
    const cloudCover = Math.round(Math.max(5, Math.min(80, 28 + wave * 24)));
    const cloudFactor = Math.max(0.1, 1 - 0.75 * Math.pow(cloudCover / 100, 3.4));
    const tempC = Number((22 + 8 * noonSinElev - wave * 2.5).toFixed(1));
    const tempFactor = Math.max(0.75, Math.min(1.05, 1 - 0.004 * Math.max(0, tempC + 10 - 25)));

    const approxPoaKwhM2 = noonSinElev * daylightHours * 0.52 * cloudFactor;
    const simulatedEnergyKwh = Number(
      Math.max(0, capacityKw * approxPoaKwhM2 * tempFactor * 0.86).toFixed(2)
    );

    points.push({
      date: dateStr,
      simulatedEnergyKwh,
      simulatedCloudCover: cloudCover,
      simulatedTempC: tempC
    });
  }

  return points;
}
