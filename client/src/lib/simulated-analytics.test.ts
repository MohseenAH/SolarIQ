import { describe, expect, it } from "vitest";
import { generateDeterministicSimulatedAnalytics } from "./simulated-analytics";

describe("deterministic simulated analytics", () => {
  it("produces identical 30-day output for identical inputs without randomness", () => {
    const input = {
      locationKey: "1-Delhi",
      latitude: 28.6139,
      capacityKw: 5,
      referenceDate: "2026-11-30"
    };
    const run1 = generateDeterministicSimulatedAnalytics(input);
    const run2 = generateDeterministicSimulatedAnalytics(input);

    expect(run1).toHaveLength(30);
    expect(run1).toEqual(run2);
    for (const pt of run1) {
      expect(Number.isFinite(pt.simulatedEnergyKwh)).toBe(true);
      expect(pt.simulatedEnergyKwh).toBeGreaterThanOrEqual(0);
    }
  });
});
