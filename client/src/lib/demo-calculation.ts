export const REFERENCE_IRRADIANCE_KW_M2 = 1;
export const DEMO_MONTH_DAYS = 30;

export type DemoCalculationInput = {
  panelAreaM2: number;
  peakSunHours: number;
  efficiencyPercent: number;
  performanceRatio: number;
  tariffInrPerKwh: number;
};

export type DemoCalculationResult = {
  capacityKwp: number;
  dailyIrradiationKwhM2: number;
  dailyEnergyKwh: number;
  monthlyEnergyKwh: number;
  monthlySavingsInr: number;
  assumptions: {
    referenceIrradianceKwM2: number;
    monthDays: number;
    currency: "INR";
  };
};

function assertValidNumber(value: number, name: string, min: number, max: number, inclusiveMin = true) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number.`);
  }
  if (inclusiveMin ? value < min : value <= min) {
    throw new RangeError(`${name} is below the allowed minimum.`);
  }
  if (value > max) {
    throw new RangeError(`${name} exceeds the allowed maximum.`);
  }
}

export function calculateDemoSolarEstimate(input: DemoCalculationInput): DemoCalculationResult {
  assertValidNumber(input.panelAreaM2, "panelAreaM2", 0, 10_000, false);
  assertValidNumber(input.peakSunHours, "peakSunHours", 0, 10, true);
  assertValidNumber(input.efficiencyPercent, "efficiencyPercent", 0, 30, false);
  assertValidNumber(input.performanceRatio, "performanceRatio", 0, 1, false);
  assertValidNumber(input.tariffInrPerKwh, "tariffInrPerKwh", 0, 100, true);

  const efficiencyFraction = input.efficiencyPercent / 100;
  const capacityKwp = input.panelAreaM2 * efficiencyFraction * REFERENCE_IRRADIANCE_KW_M2;
  const dailyIrradiationKwhM2 = input.peakSunHours * REFERENCE_IRRADIANCE_KW_M2;
  const dailyEnergyKwh =
    input.panelAreaM2 * dailyIrradiationKwhM2 * efficiencyFraction * input.performanceRatio;
  const monthlyEnergyKwh = dailyEnergyKwh * DEMO_MONTH_DAYS;
  const monthlySavingsInr = monthlyEnergyKwh * input.tariffInrPerKwh;

  return {
    capacityKwp: Number(capacityKwp.toFixed(3)),
    dailyIrradiationKwhM2: Number(dailyIrradiationKwhM2.toFixed(3)),
    dailyEnergyKwh: Number(dailyEnergyKwh.toFixed(3)),
    monthlyEnergyKwh: Number(monthlyEnergyKwh.toFixed(3)),
    monthlySavingsInr: Number(monthlySavingsInr.toFixed(2)),
    assumptions: {
      referenceIrradianceKwM2: REFERENCE_IRRADIANCE_KW_M2,
      monthDays: DEMO_MONTH_DAYS,
      currency: "INR"
    }
  };
}
