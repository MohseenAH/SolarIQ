const DB_CONNECTION_ERROR_NAMES = new Set([
  "SequelizeConnectionError",
  "SequelizeConnectionRefusedError",
  "SequelizeHostNotFoundError",
  "SequelizeHostNotReachableError",
  "SequelizeInvalidConnectionError",
  "SequelizeConnectionTimedOutError",
  "SequelizeAccessDeniedError"
]);

export function notFound(_req, _res, next) {
  next(Object.assign(new Error("Route not found."), { status: 404, code: "NOT_FOUND" }));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body."
      }
    });
  }

  if (DB_CONNECTION_ERROR_NAMES.has(err?.name)) {
    if (process.env.NODE_ENV !== "test") console.error(err);
    return res.status(503).json({
      success: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database service is currently unavailable. Please try again shortly."
      }
    });
  }

  const status = err?.status || 500;
  if (status >= 500 && process.env.NODE_ENV !== "test") {
    console.error(err);
  }

  const code = err?.code || (status === 503 ? "SERVICE_UNAVAILABLE" : "INTERNAL_ERROR");
  const message =
    status === 503
      ? err?.code === "DATABASE_UNAVAILABLE"
        ? "Database service is currently unavailable. Please try again shortly."
        : "Service is currently unavailable. Please try again shortly."
      : status >= 500
        ? "Something went wrong on the server. Please try again."
        : err?.message || "Request failed.";

  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(err?.fields ? { fields: err.fields } : {})
    }
  });
}
