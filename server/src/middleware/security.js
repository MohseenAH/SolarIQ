import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

/**
 * Guards browser cookie/credential auth mutation routes against CSRF and
 * unapproved cross-origin calls: requires an explicit approved Origin header
 * and application/json Content-Type.
 */
export function requireTrustedBrowserMutation(req, _res, next) {
  const origin = req.headers.origin;
  if (!origin || !env.clientOrigins.includes(origin)) {
    return next(new AppError(403, "FORBIDDEN_ORIGIN", "Request origin is not permitted."));
  }
  if (!req.is("application/json")) {
    return next(
      new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.")
    );
  }
  return next();
}

export function noStore(_req, res, next) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  next();
}
