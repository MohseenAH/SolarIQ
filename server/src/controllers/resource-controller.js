import { ForeignKeyConstraintError } from "sequelize";
import { sequelize } from "../config/database.js";
import { Forecast, Location, SolarPanel } from "../models/index.js";
import * as authService from "../services/auth-service.js";
import {
  createFiveDayForecasts,
  createForecast,
  dashboard,
  listPaginatedForecasts,
  owned,
  serializeForecast,
  serializeLocation,
  serializePanel
} from "../services/domain-service.js";
import { invalidateLocationWeather } from "../services/weather-service.js";
import { AppError, asyncHandler } from "../utils/errors.js";
import { clearRefreshCookieOptions } from "../utils/tokens.js";
import {
  forecastSchema,
  locationSchema,
  multiDayForecastSchema,
  paginationQuerySchema,
  panelSchema,
  updateUserSchema,
  validate
} from "../validators/schemas.js";

const responder = (data, status = 200) => ({ status, body: { success: true, data } });

function serializeModel(Model, row) {
  if (Model === Location) return serializeLocation(row);
  if (Model === SolarPanel) return serializePanel(row);
  if (Model === Forecast) return serializeForecast(row);
  return row;
}

function crud(Model, schema) {
  return {
    create: asyncHandler(async (req, res) => {
      const row = await Model.create({ ...validate(schema, req.body), userId: req.auth.sub });
      const result = responder(serializeModel(Model, row), 201);
      res.status(result.status).json(result.body);
    }),
    list: asyncHandler(async (req, res) => {
      const rows = await Model.findAll({
        where: { userId: req.auth.sub },
        order: [["createdAt", "ASC"], ["id", "ASC"]]
      });
      res.json(responder(rows.map((r) => serializeModel(Model, r))).body);
    }),
    get: asyncHandler(async (req, res) => {
      const row = await owned(Model, Number(req.params.id), req.auth.sub);
      res.json(responder(serializeModel(Model, row)).body);
    }),
    update: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const data = validate(schema, req.body);

      if (Model === Location) {
        const updated = await sequelize.transaction(async (transaction) => {
          const row = await owned(Location, id, req.auth.sub);
          const coordsChanged =
            Number(row.latitude) !== data.latitude ||
            Number(row.longitude) !== data.longitude ||
            row.timezone !== data.timezone;
          await row.update(data, { transaction });
          if (coordsChanged) {
            await invalidateLocationWeather(row.id, transaction);
          }
          return row;
        });
        res.json(responder(serializeLocation(updated)).body);
        return;
      }

      const row = await owned(Model, id, req.auth.sub);
      await row.update(data);
      res.json(responder(serializeModel(Model, row)).body);
    }),
    remove: asyncHandler(async (req, res) => {
      const row = await owned(Model, Number(req.params.id), req.auth.sub);
      try {
        await row.destroy();
      } catch (error) {
        if (
          error instanceof ForeignKeyConstraintError ||
          error?.name === "SequelizeForeignKeyConstraintError"
        ) {
          throw new AppError(
            409,
            "RESOURCE_IN_USE",
            "This resource cannot be deleted while existing forecasts reference it."
          );
        }
        throw error;
      }
      res.status(204).send();
    })
  };
}

export const locations = crud(Location, locationSchema);
export const panels = crud(SolarPanel, panelSchema);

export const generateForecast = asyncHandler(async (req, res) => {
  const created = await createForecast(req.auth.sub, validate(forecastSchema, req.body));
  res.status(201).json(responder(created, 201).body);
});

export const generateFiveDayForecast = asyncHandler(async (req, res) => {
  const result = await createFiveDayForecasts(
    req.auth.sub,
    validate(multiDayForecastSchema, req.body)
  );
  res.status(201).json(responder(result, 201).body);
});

export const listForecasts = asyncHandler(async (req, res) => {
  const query = validate(paginationQuerySchema, req.query);
  const data = await listPaginatedForecasts(req.auth.sub, query);
  res.json(responder(data).body);
});

export const getForecast = asyncHandler(async (req, res) => {
  const row = await owned(Forecast, Number(req.params.id), req.auth.sub);
  res.json(responder(serializeForecast(row)).body);
});

function parseOptionalPositiveId(raw) {
  if (raw === undefined || raw === "") return undefined;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Query ID filter must be a positive integer.");
  }
  return num;
}

export const dashboardSummary = asyncHandler(async (req, res) => {
  const data = await dashboard(req.auth.sub, {
    locationId: parseOptionalPositiveId(req.query.locationId),
    solarPanelId: parseOptionalPositiveId(req.query.solarPanelId)
  });
  res.json(responder(data.summary).body);
});

export const dashboardForecast = asyncHandler(async (req, res) => {
  const data = await dashboard(req.auth.sub, {
    locationId: parseOptionalPositiveId(req.query.locationId),
    solarPanelId: parseOptionalPositiveId(req.query.solarPanelId)
  });
  res.json(responder(data).body);
});

export const dashboardEnergy = asyncHandler(async (req, res) => {
  const data = await dashboard(req.auth.sub, {
    locationId: parseOptionalPositiveId(req.query.locationId),
    solarPanelId: parseOptionalPositiveId(req.query.solarPanelId)
  });
  res.json(responder(data.energy).body);
});

export const updateUser = asyncHandler(async (req, res) => {
  const payload = validate(updateUserSchema, req.body);
  const result = await authService.updateProfile(req.auth.sub, payload);
  if (result.passwordChanged) {
    res.clearCookie("refreshToken", clearRefreshCookieOptions());
  }
  res.json(responder({ ...result.user, passwordChanged: result.passwordChanged }).body);
});
