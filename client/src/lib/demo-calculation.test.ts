import { describe, expect, it } from "vitest";
import { calculateDemoSolarEstimate } from "./demo-calculation";
import { DEFAULT_DEMO_RAW_INPUTS, demoInputSchema } from "../schemas/demo";

describe("SolarIQ public demo calculation", () => {
  it("matches the baseline default oracle (4 kWp, 16 kWh/day, 480 kWh/month, INR 3840)", () => {
    const parsed = demoInputSchema.parse(DEFAULT_DEMO_RAW_INPUTS);
    const result = calculateDemoSolarEstimate(parsed);
    expect(result.capacityKwp).toBe(4);
    expect(result.dailyIrradiationKwhM2).toBe(5);
    expect(result.dailyEnergyKwh).toBe(16);
    expect(result.monthlyEnergyKwh).toBe(480);
    expect(result.monthlySavingsInr).toBe(3840);
  });

  it("matches oracle 2 (area=10, efficiency=20%, PSH=4, PR=0.75, tariff=8)", () => {
    const result = calculateDemoSolarEstimate({
      panelAreaM2: 10,
      efficiencyPercent: 20,
      peakSunHours: 4,
      performanceRatio: 0.75,
      tariffInrPerKwh: 8
    });
    expect(result.capacityKwp).toBe(2);
    expect(result.dailyEnergyKwh).toBe(6);
    expect(result.monthlyEnergyKwh).toBe(180);
    expect(result.monthlySavingsInr).toBe(1440);
  });

  it("returns zero energy and zero savings when peak sun hours is 0", () => {
    const result = calculateDemoSolarEstimate({
      panelAreaM2: 20,
      efficiencyPercent: 20,
      peakSunHours: 0,
      performanceRatio: 0.8,
      tariffInrPerKwh: 8
    });
    expect(result.capacityKwp).toBe(4);
    expect(result.dailyEnergyKwh).toBe(0);
    expect(result.monthlyEnergyKwh).toBe(0);
    expect(result.monthlySavingsInr).toBe(0);
  });

  it("keeps energy unchanged and yields zero savings when tariff is 0", () => {
    const result = calculateDemoSolarEstimate({
      panelAreaM2: 20,
      efficiencyPercent: 20,
      peakSunHours: 5,
      performanceRatio: 0.8,
      tariffInrPerKwh: 0
    });
    expect(result.dailyEnergyKwh).toBe(16);
    expect(result.monthlyEnergyKwh).toBe(480);
    expect(result.monthlySavingsInr).toBe(0);
  });

  it("rejects blank strings, negative values, and non-finite values without clamping", () => {
    expect(demoInputSchema.safeParse({ ...DEFAULT_DEMO_RAW_INPUTS, panelAreaM2: "" }).success).toBe(false);
    expect(demoInputSchema.safeParse({ ...DEFAULT_DEMO_RAW_INPUTS, peakSunHours: "-1" }).success).toBe(false);
    expect(demoInputSchema.safeParse({ ...DEFAULT_DEMO_RAW_INPUTS, efficiencyPercent: "35" }).success).toBe(false);
    expect(demoInputSchema.safeParse({ ...DEFAULT_DEMO_RAW_INPUTS, performanceRatio: "1.2" }).success).toBe(false);
    expect(demoInputSchema.safeParse({ ...DEFAULT_DEMO_RAW_INPUTS, tariffInrPerKwh: "Infinity" }).success).toBe(false);
    expect(() =>
      calculateDemoSolarEstimate({
        panelAreaM2: Number.NaN,
        peakSunHours: 5,
        efficiencyPercent: 20,
        performanceRatio: 0.8,
        tariffInrPerKwh: 8
      })
    ).toThrow();
  });
});
