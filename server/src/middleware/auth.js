import { verifyAccessToken } from "../utils/tokens.js";
import { AppError } from "../utils/errors.js";
export function authenticate(req, _res, next) { const token = req.headers.authorization?.replace(/^Bearer\s+/i, ""); if (!token) return next(new AppError(401, "UNAUTHORIZED", "Authentication is required.")); try { req.auth = verifyAccessToken(token); next(); } catch { next(new AppError(401, "UNAUTHORIZED", "Your session is invalid or expired.")); } }
