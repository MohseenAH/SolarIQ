export type User = {
  id: number;
  name: string;
  email: string;
  createdAt?: string;
};

export type Location = {
  id: number;
  userId?: number;
  name: string;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
};

export type Panel = {
  id: number;
  userId?: number;
  name: string;
  capacityKw: number;
  panelType: string;
  efficiency: number;
  tiltAngle: number;
  azimuthAngle: number;
};

export type ForecastFactors = {
  schemaVersion?: number;
  modelVersion?: string;
  model?: string;
  daylightHours?: number;
  cloudFactor?: number;
  temperatureFactor?: number;
  residualLossFactor?: number;
  poaIrradiationKwhM2?: number;
  clearSkyGhiKwhM2?: number;
  locationInput?: {
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    timezone: string;
  };
  panelInput?: {
    id: number;
    name: string;
    panelType: string;
    capacityKw: number;
    efficiency: number;
    tiltAngle: number;
    azimuthAngle: number;
  };
  weatherInput?: {
    source: string;
    temperature: number;
    cloudCover: number;
    humidity: number | null;
    windSpeed: number | null;
    condition: string | null;
    observationAt: string | null;
    retrievedAt: string;
    isCached: boolean;
    slotCount: number | null;
  };
  assumptions?: string[];
  [key: string]: unknown;
};

export type Forecast = {
  id: number;
  locationId: number;
  solarPanelId: number;
  forecastDate: string;
  irradiance: number;
  adjustedIrradiance: number;
  temperature: number;
  cloudCover: number;
  predictedEnergyKwh: number;
  factors: ForecastFactors;
  createdAt?: string;
};

export type PaginatedForecasts = {
  items: Forecast[];
  total: number;
  limit: number;
  offset: number;
};

export type WeatherSnapshotDto = {
  id: number;
  locationId: number;
  temperature: number;
  cloudCover: number;
  humidity: number | null;
  windSpeed: number | null;
  condition: string | null;
  capturedAt: string;
  ageMinutes: number;
  isStale: boolean;
};

export type DashboardSummary = {
  todayProductionKwh: number | null;
  averageProductionKwh: number | null;
  windowTotalKwh: number;
  coveredDaysCount: number;
  recentWindowDays: number;
  panelCapacityKw: number;
  totalInstalledCapacityKw: number;
  forecastCount: number;
};

export type DashboardData = {
  selectedLocationId: number | null;
  selectedPanelId: number | null;
  localToday: string | null;
  summary: DashboardSummary;
  forecast: Forecast | null;
  energy: Forecast[];
  weather: WeatherSnapshotDto | null;
  locations: Location[];
  panels: Panel[];
  recentForecasts: Forecast[];
};

export type FiveDayGenerationResult = {
  localToday: string;
  generated: Forecast[];
  daysCovered: number;
};

export type ApiErrorInfo = {
  message: string;
  code?: string;
  status?: number;
  fields?: Record<string, string>;
};

export function extractApiError(err: unknown, fallback: string): ApiErrorInfo {
  const axiosErr = err as {
    code?: string;
    message?: string;
    response?: {
      status?: number;
      data?: {
        error?: {
          code?: string;
          message?: string;
          fields?: Record<string, string>;
        };
      };
    };
  };

  if (!axiosErr?.response) {
    if (axiosErr?.code === "ECONNABORTED") {
      return {
        code: "TIMEOUT",
        message: "The request timed out. Please check your connection and try again."
      };
    }
    if (axiosErr?.code === "ERR_NETWORK" || axiosErr?.message === "Network Error") {
      return {
        code: "SERVER_UNAVAILABLE",
        message:
          "Unable to reach the SolarIQ API server. Please ensure the backend server is running and try again."
      };
    }
    return { message: fallback };
  }

  const status = axiosErr.response.status;
  const apiError = axiosErr.response.data?.error;
  const code = apiError?.code;

  if (status === 404 || status === 405) {
    return {
      status,
      code: code || "BACKEND_NOT_CONNECTED",
      message:
        "The SolarIQ backend API is not connected in this deployment. Use the public /demo calculator or configure a backend server."
    };
  }
  if (status === 503 || code === "DATABASE_UNAVAILABLE") {
    return {
      status,
      code: code || "DATABASE_UNAVAILABLE",
      message: "The database service is currently unavailable. Please try again shortly."
    };
  }
  if (status === 429 || code === "RATE_LIMITED") {
    return {
      status,
      code: code || "RATE_LIMITED",
      message: "Too many attempts. Please wait a few minutes and try again."
    };
  }
  if (status === 403 && (code === "FORBIDDEN_ORIGIN" || code === "CORS_ORIGIN_FORBIDDEN")) {
    return {
      status,
      code,
      message:
        "Request blocked by origin security policy. Verify your browser URL and server CLIENT_ORIGIN configuration."
    };
  }
  if (status === 404 || status === 405) {
    return {
      status,
      code: code || "API_UNAVAILABLE",
      message:
        "The SolarIQ backend API is not connected in this public demo deployment. Use /demo for the browser-only calculator."
    };
  }
  if (status !== undefined && status >= 500) {
    return {
      status,
      code: code || "INTERNAL_ERROR",
      message: "The server encountered an unexpected error. Please try again later."
    };
  }

  return {
    status,
    code,
    fields: apiError?.fields,
    message: apiError?.message || fallback
  };
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  return extractApiError(err, fallback).message;
}
