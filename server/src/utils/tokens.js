import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { env } from "../config/env.js";

export function parseDurationMs(value, fallbackMs = 7 * 24 * 60 * 60 * 1000) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value * 1000;
  }
  if (typeof value !== "string") return fallbackMs;
  const trimmed = value.trim();
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(trimmed);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] || "s").toLowerCase();
  const multipliers = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * (multipliers[unit] || 1000);
}

export const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email, type: "access" }, env.accessSecret, {
    algorithm: "HS256",
    expiresIn: env.accessExpiresIn
  });

export const signRefreshToken = (user) =>
  jwt.sign(
    { sub: user.id, type: "refresh", jti: crypto.randomUUID() },
    env.refreshSecret,
    {
      algorithm: "HS256",
      expiresIn: env.refreshExpiresIn
    }
  );

export const verifyAccessToken = (token) => {
  const payload = jwt.verify(token, env.accessSecret, { algorithms: ["HS256"] });
  if (!payload || typeof payload !== "object" || payload.type !== "access") {
    throw new Error("Invalid access token type");
  }
  return payload;
};

export const verifyRefreshToken = (token) => {
  const payload = jwt.verify(token, env.refreshSecret, { algorithms: ["HS256"] });
  if (!payload || typeof payload !== "object" || payload.type !== "refresh" || !payload.jti) {
    throw new Error("Invalid refresh token type");
  }
  return payload;
};

export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    maxAge: parseDurationMs(env.refreshExpiresIn, 7 * 24 * 60 * 60 * 1000),
    path: "/api/auth"
  };
}

export function clearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    path: "/api/auth"
  };
}
