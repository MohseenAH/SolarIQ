import { z } from "zod";
import { isValidTimezone } from "../services/forecast-engine.js";

const finiteNumber = (label) =>
  z.preprocess(
    (val) => {
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) return Number.NaN;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ invalid_type_error: `${label} must be a valid number.` })
      .finite(`${label} must be finite.`)
  );

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128)
});

export const loginSchema = registerSchema.pick({ email: true, password: true });

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
    currentPassword: z.string().optional(),
    password: z.string().optional()
  })
  .superRefine((data, ctx) => {
    const hasPassword = typeof data.password === "string" && data.password.length > 0;
    if (hasPassword) {
      if (data.password.length < 8 || data.password.length > 128) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["password"],
          message: "New password must be 8 to 128 characters."
        });
      }
      if (!data.currentPassword || data.currentPassword.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currentPassword"],
          message: "Current password is required to change your password."
        });
      }
    }
  })
  .transform((data) => ({
    name: data.name,
    currentPassword: data.currentPassword || undefined,
    password: data.password && data.password.length > 0 ? data.password : undefined
  }));

export const locationSchema = z.object({
  name: z.string().trim().min(2, "Location name must be at least 2 characters.").max(120),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  latitude: finiteNumber("Latitude").pipe(z.number().gte(-90).lte(90)),
  longitude: finiteNumber("Longitude").pipe(z.number().gte(-180).lte(180)),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required.")
    .max(64)
    .refine(isValidTimezone, "Timezone must be a valid IANA timezone (for example, Asia/Kolkata).")
});

export const panelSchema = z.object({
  name: z.string().trim().min(2, "Panel name must be at least 2 characters.").max(120),
  capacityKw: finiteNumber("Capacity (kW)").pipe(z.number().gt(0).lte(100_000)),
  panelType: z.string().trim().min(2, "Panel type is required.").max(80),
  efficiency: finiteNumber("Efficiency").pipe(z.number().gt(0).lte(1)),
  tiltAngle: finiteNumber("Tilt angle").pipe(z.number().gte(0).lte(90)),
  azimuthAngle: finiteNumber("Azimuth angle").pipe(z.number().gte(0).lt(360))
});

export const forecastSchema = z.object({
  locationId: finiteNumber("locationId").pipe(z.number().int().positive()),
  solarPanelId: finiteNumber("solarPanelId").pipe(z.number().int().positive()),
  forecastDate: z.string().date().optional()
});

export const multiDayForecastSchema = z.object({
  locationId: finiteNumber("locationId").pipe(z.number().int().positive()),
  solarPanelId: finiteNumber("solarPanelId").pipe(z.number().int().positive())
});

export const paginationQuerySchema = z.object({
  limit: z.preprocess(
    (v) => (v === undefined || v === "" ? 50 : Number(v)),
    z.number().int().min(1).max(100)
  ),
  offset: z.preprocess(
    (v) => (v === undefined || v === "" ? 0 : Number(v)),
    z.number().int().min(0)
  ),
  locationId: z.preprocess(
    (v) => (v === undefined || v === "" ? undefined : Number(v)),
    z.number().int().positive().optional()
  ),
  solarPanelId: z.preprocess(
    (v) => (v === undefined || v === "" ? undefined : Number(v)),
    z.number().int().positive().optional()
  ),
  from: z.string().date().optional(),
  to: z.string().date().optional()
});

export function validate(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues[0]?.message || "Invalid request.";
    const fields = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".");
      if (key && !fields[key]) {
        fields[key] = issue.message;
      }
    }
    const error = Object.assign(new Error(message), {
      status: 400,
      code: "VALIDATION_ERROR",
      ...(Object.keys(fields).length > 0 ? { fields } : {})
    });
    throw error;
  }
  return result.data;
}
