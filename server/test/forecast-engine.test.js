import { describe, expect, it } from "vitest";
import {
  calculateCloudFactor,
  calculateIntervalEnergyKwh,
  calculatePoaEnergyKwh,
  calculateSolarForecast,
  calculateTemperatureFactor,
  resolveLocalDate
} from "../src/services/forecast-engine.js";

const base = {
  latitude: 28.6,
  longitude: 77.2,
  date: "2026-06-21",
  temperature: 28,
  cloudCover: 10,
  panelCapacityKw: 5,
  efficiency: 0.2,
  tiltAngle: 20,
  azimuthAngle: 180
};

describe("physics forecast engine & numerical oracles", () => {
  it("oracle 3: scales nameplate capacity by POA irradiation without double-counting efficiency", () => {
    const energy = calculatePoaEnergyKwh({
      capacityKw: 5,
      poaIrradianceKwhM2: 5,
      temperatureFactor: 1,
      residualLossFactor: 0.86
    });
    expect(energy).toBeCloseTo(21.5, 6);

    const eff20 = calculateSolarForecast({ ...base, efficiency: 0.2 });
    const eff30 = calculateSolarForecast({ ...base, efficiency: 0.3 });
    expect(eff30.predictedEnergyKwh).toBe(eff20.predictedEnergyKwh);
  });

  it("oracle 4: constant interval POA 1000 W/m² and 500 W/m² for 1h, plus zero/nighttime", () => {
    expect(
      calculateIntervalEnergyKwh({
        poaIrradianceWm2: 1000,
        capacityKw: 5,
        temperatureFactor: 1,
        residualLossFactor: 1,
        hours: 1
      })
    ).toBeCloseTo(5, 6);

    expect(
      calculateIntervalEnergyKwh({
        poaIrradianceWm2: 500,
        capacityKw: 5,
        temperatureFactor: 1,
        residualLossFactor: 1,
        hours: 1
      })
    ).toBeCloseTo(2.5, 6);

    expect(
      calculateIntervalEnergyKwh({
        poaIrradianceWm2: 0,
        capacityKw: 5,
        temperatureFactor: 1,
        residualLossFactor: 1,
        hours: 1
      })
    ).toBe(0);

    // Polar night produces exact zero
    const polarNight = calculateSolarForecast({ ...base, latitude: 89, date: "2026-12-21" });
    expect(polarNight.predictedEnergyKwh).toBe(0);
    expect(polarNight.factors.daylightHours).toBe(0);
  });

  it("oracle 5: temperature correction gamma = -0.004/°C at cell 45°C gives factor 0.92 and 19.78 kWh", () => {
    const factor = calculateTemperatureFactor({ cellTempC: 45 });
    expect(factor).toBeCloseTo(0.92, 6);
    const energy = calculatePoaEnergyKwh({
      capacityKw: 5,
      poaIrradianceKwhM2: 5,
      temperatureFactor: factor,
      residualLossFactor: 0.86
    });
    expect(energy).toBeCloseTo(19.78, 6);
  });

  it("oracle 6: cloud law c=0 -> 1, c=100 -> 0.25 and applied monotonically once", () => {
    expect(calculateCloudFactor(0)).toBe(1);
    expect(calculateCloudFactor(100)).toBeCloseTo(0.25, 6);
    const clear = calculateSolarForecast({ ...base, cloudCover: 0 });
    const overcast = calculateSolarForecast({ ...base, cloudCover: 100 });
    expect(overcast.predictedEnergyKwh).toBeLessThan(clear.predictedEnergyKwh);
    expect(overcast.poaIrradiationKwhM2 / clear.poaIrradiationKwhM2).toBeCloseTo(0.25, 3);
  });

  it("oracle 7: horizontal panel energy is azimuth-invariant; east/west positive and symmetric", () => {
    const horiz = [0, 90, 180, 270].map((azimuthAngle) =>
      calculateSolarForecast({ ...base, tiltAngle: 0, azimuthAngle })
    );
    for (const item of horiz) {
      expect(Math.abs(item.rawPredictedEnergyKwh - horiz[0].rawPredictedEnergyKwh)).toBeLessThan(1e-6);
    }

    const east = calculateSolarForecast({ ...base, tiltAngle: 25, azimuthAngle: 90 });
    const west = calculateSolarForecast({ ...base, tiltAngle: 25, azimuthAngle: 270 });
    expect(east.predictedEnergyKwh).toBeGreaterThan(0);
    expect(west.predictedEnergyKwh).toBeGreaterThan(0);
    expect(Math.abs(east.rawPredictedEnergyKwh - west.rawPredictedEnergyKwh)).toBeLessThan(1e-6);
  });

  it("oracle 8: rejects invalid coordinates, dates, negative capacity, NaN, and out-of-range fields", () => {
    expect(() => calculateSolarForecast({ ...base, latitude: 120 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, longitude: -181 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, panelCapacityKw: -5 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, efficiency: 0 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, efficiency: 1.5 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, tiltAngle: 95 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, azimuthAngle: 360 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, cloudCover: 101 })).toThrow();
    expect(() => calculateSolarForecast({ ...base, temperature: Number.NaN })).toThrow();
    expect(() => calculateSolarForecast({ ...base, date: "bad" })).toThrow();
    expect(() => calculateSolarForecast({ ...base, date: "2026-02-30" })).toThrow();

    // Zero capacity is an allowed pure-math boundary returning 0
    expect(calculateSolarForecast({ ...base, panelCapacityKw: 0 }).predictedEnergyKwh).toBe(0);
  });

  it("oracle 9: resolves local calendar date via IANA timezone, supports leap day and southern hemisphere reversal", () => {
    expect(resolveLocalDate("Asia/Kolkata", new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(resolveLocalDate("America/Los_Angeles", new Date("2026-11-30T05:00:00Z"))).toBe("2026-11-29");

    // Leap day 2024-02-29 works cleanly
    const leap = calculateSolarForecast({ ...base, date: "2024-02-29" });
    expect(leap.predictedEnergyKwh).toBeGreaterThan(0);

    // Southern hemisphere seasonal reversal (Sydney) & hemisphere orientation on equinox
    const sydSummerNorth = calculateSolarForecast({
      ...base,
      latitude: -33.8688,
      longitude: 151.2093,
      date: "2026-12-21",
      tiltAngle: 30,
      azimuthAngle: 0
    });
    const sydWinterNorth = calculateSolarForecast({
      ...base,
      latitude: -33.8688,
      longitude: 151.2093,
      date: "2026-06-21",
      tiltAngle: 30,
      azimuthAngle: 0
    });
    const sydEquinoxNorth = calculateSolarForecast({
      ...base,
      latitude: -33.8688,
      longitude: 151.2093,
      date: "2026-03-21",
      tiltAngle: 30,
      azimuthAngle: 0
    });
    const sydEquinoxSouth = calculateSolarForecast({
      ...base,
      latitude: -33.8688,
      longitude: 151.2093,
      date: "2026-03-21",
      tiltAngle: 30,
      azimuthAngle: 180
    });
    expect(sydSummerNorth.predictedEnergyKwh).toBeGreaterThan(sydWinterNorth.predictedEnergyKwh);
    expect(sydEquinoxNorth.predictedEnergyKwh).toBeGreaterThan(sydEquinoxSouth.predictedEnergyKwh);
  });
});
