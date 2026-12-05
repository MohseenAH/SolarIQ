import { z } from "zod";

const finiteInput = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .transform((raw, ctx) => {
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a valid finite number.`
        });
        return z.NEVER;
      }
      return num;
    });

export const demoInputSchema = z.object({
  panelAreaM2: finiteInput("Panel area").pipe(
    z
      .number()
      .gt(0, "Panel area must be greater than 0 m².")
      .lte(10_000, "Panel area must be at most 10,000 m².")
  ),
  peakSunHours: finiteInput("Peak sunlight hours").pipe(
    z
      .number()
      .gte(0, "Peak sunlight hours cannot be negative.")
      .lte(10, "Peak sunlight hours must be between 0 and 10 h/day.")
  ),
  efficiencyPercent: finiteInput("Panel efficiency").pipe(
    z
      .number()
      .gt(0, "Panel efficiency must be greater than 0%.")
      .lte(30, "Panel efficiency must be at most 30%.")
  ),
  performanceRatio: finiteInput("System performance ratio").pipe(
    z
      .number()
      .gt(0, "Performance ratio must be greater than 0.")
      .lte(1, "Performance ratio must be at most 1.")
  ),
  tariffInrPerKwh: finiteInput("Electricity tariff").pipe(
    z
      .number()
      .gte(0, "Electricity tariff cannot be negative.")
      .lte(100, "Electricity tariff must be at most INR 100/kWh.")
  )
});

export type DemoRawInputs = {
  panelAreaM2: string;
  peakSunHours: string;
  efficiencyPercent: string;
  performanceRatio: string;
  tariffInrPerKwh: string;
};

export const DEFAULT_DEMO_RAW_INPUTS: DemoRawInputs = {
  panelAreaM2: "20",
  peakSunHours: "5",
  efficiencyPercent: "20",
  performanceRatio: "0.80",
  tariffInrPerKwh: "8"
};
