import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import {
  clearRefreshCookieOptions,
  hashToken,
  parseDurationMs,
  refreshCookieOptions,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken
} from "../src/utils/tokens.js";
import { requireTrustedBrowserMutation } from "../src/middleware/security.js";

describe("token utilities and browser Origin/CSRF guard", () => {
  beforeEach(() => {
    env.accessSecret = "access-secret-key-with-at-least-32-chars";
    env.refreshSecret = "refresh-secret-key-with-at-least-32-chars";
    env.refreshExpiresIn = "7d";
    env.clientOrigins = ["http://localhost:5173"];
  });

  it("issues distinct refresh tokens with unique jti in the same millisecond", () => {
    const user = { id: 1, email: "user@example.com" };
    const t1 = signRefreshToken(user);
    const t2 = signRefreshToken(user);
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).not.toBe(hashToken(t2));
    const p1 = verifyRefreshToken(t1);
    const p2 = verifyRefreshToken(t2);
    expect(p1.jti).toBeTruthy();
    expect(p2.jti).toBeTruthy();
    expect(p1.jti).not.toBe(p2.jti);
  });

  it("rejects cross-type token verification", () => {
    const user = { id: 1, email: "user@example.com" };
    const access = signAccessToken(user);
    const refresh = signRefreshToken(user);
    expect(verifyAccessToken(access).type).toBe("access");
    expect(() => verifyRefreshToken(access)).toThrow();
    expect(() => verifyAccessToken(refresh)).toThrow();
  });

  it("matches cookie maxAge to refreshExpiresIn and omits maxAge when clearing cookie", () => {
    env.refreshExpiresIn = "12h";
    expect(parseDurationMs("12h")).toBe(12 * 60 * 60 * 1000);
    expect(refreshCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      maxAge: 12 * 60 * 60 * 1000,
      path: "/api/auth"
    });
    expect(clearRefreshCookieOptions()).not.toHaveProperty("maxAge");
  });

  it("rejects missing Origin, hostile Origin, and non-JSON Content-Type on auth mutations", () => {
    const runMiddleware = (headers, contentType = "application/json") => {
      const req = {
        headers,
        is: (type) => contentType === type
      };
      const next = vi.fn();
      requireTrustedBrowserMutation(req, {}, next);
      return next.mock.calls[0]?.[0];
    };

    expect(runMiddleware({})).toMatchObject({ status: 403, code: "FORBIDDEN_ORIGIN" });
    expect(runMiddleware({ origin: "https://evil.example" })).toMatchObject({
      status: 403,
      code: "FORBIDDEN_ORIGIN"
    });
    expect(runMiddleware({ origin: "http://localhost:5173" }, "text/plain")).toMatchObject({
      status: 415,
      code: "UNSUPPORTED_MEDIA_TYPE"
    });
    expect(runMiddleware({ origin: "http://localhost:5173" })).toBeUndefined();
  });
});
