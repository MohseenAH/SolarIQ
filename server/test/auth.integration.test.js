import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { sequelize } from "../src/config/database.js";
import {
  resetIsolatedTestDb,
  setupIsolatedTestDb,
  teardownIsolatedTestDb
} from "./setup-db.js";

let server;
let baseUrl;
const origin = env.clientOrigins[0] || "http://localhost:5173";

async function apiFetch(path, { method = "GET", body, token, cookie, includeOrigin = true } = {}) {
  const headers = {};
  if (body !== undefined || (method === "POST" && path.startsWith("/api/auth/"))) {
    headers["Content-Type"] = "application/json";
  }
  if (includeOrigin && method !== "GET") {
    headers.Origin = origin;
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : method === "POST" ? "{}" : undefined
  });
  const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  const rawCookie = setCookies.find((c) => c.startsWith("refreshToken="))?.split(";")[0] || null;
  const json = response.status === 204 ? null : await response.json().catch(() => null);
  return { status: response.status, json, cookie: rawCookie, setCookies };
}

describe("auth, session rotation, password safety, and health (isolated MySQL)", () => {
  beforeAll(async () => {
    await setupIsolatedTestDb();
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await resetIsolatedTestDb();
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await teardownIsolatedTestDb();
  });

  it("registers, logs in, fetches me, rotates refresh atomically, and rejects replay/concurrent race", async () => {
    const reg = await apiFetch("/api/auth/register", {
      method: "POST",
      body: { name: "Alice Solar", email: "alice@example.com", password: "Password123!" }
    });
    expect(reg.status).toBe(201);
    expect(reg.json.data.accessToken).toBeTruthy();
    expect(reg.cookie).toBeTruthy();

    // Duplicate email rejected with 409
    const dup = await apiFetch("/api/auth/register", {
      method: "POST",
      body: { name: "Alice Two", email: "alice@example.com", password: "Password123!" }
    });
    expect(dup.status).toBe(409);

    // Me succeeds with access token
    const me = await apiFetch("/api/auth/me", { token: reg.json.data.accessToken });
    expect(me.status).toBe(200);
    expect(me.json.data.email).toBe("alice@example.com");

    // Concurrent refresh with the same cookie: exactly 1 succeeds and 1 fails
    const [r1, r2] = await Promise.all([
      apiFetch("/api/auth/refresh", { method: "POST", cookie: reg.cookie }),
      apiFetch("/api/auth/refresh", { method: "POST", cookie: reg.cookie })
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 401]);

    const winner = r1.status === 200 ? r1 : r2;
    expect(winner.cookie).toBeTruthy();
    expect(winner.cookie).not.toBe(reg.cookie);

    // Old rotated token is permanently rejected
    const replay = await apiFetch("/api/auth/refresh", { method: "POST", cookie: reg.cookie });
    expect(replay.status).toBe(401);

    // Logout clears refresh token
    const out = await apiFetch("/api/auth/logout", { method: "POST", cookie: winner.cookie });
    expect(out.status).toBe(200);

    const postLogoutRefresh = await apiFetch("/api/auth/refresh", {
      method: "POST",
      cookie: winner.cookie
    });
    expect(postLogoutRefresh.status).toBe(401);
  });

  it("enforces current password on password change, revokes refresh token, and blocks missing Origin", async () => {
    const missingOrigin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "bob@example.com", password: "Password123!" },
      includeOrigin: false
    });
    expect(missingOrigin.status).toBe(403);

    const reg = await apiFetch("/api/auth/register", {
      method: "POST",
      body: { name: "Bob Solar", email: "bob@example.com", password: "Password123!" }
    });
    const token = reg.json.data.accessToken;
    const oldCookie = reg.cookie;

    // Name-only update works without password
    const nameOnly = await apiFetch("/api/users/me", {
      method: "PUT",
      token,
      body: { name: "Bob Updated" }
    });
    expect(nameOnly.status).toBe(200);
    expect(nameOnly.json.data.name).toBe("Bob Updated");

    // Wrong current password rejected
    const wrongCurrent = await apiFetch("/api/users/me", {
      method: "PUT",
      token,
      body: { name: "Bob Updated", currentPassword: "WrongPassword1!", password: "NewPassword123!" }
    });
    expect(wrongCurrent.status).toBe(401);

    // Correct current password succeeds and revokes refresh token
    const changed = await apiFetch("/api/users/me", {
      method: "PUT",
      token,
      body: { name: "Bob Updated", currentPassword: "Password123!", password: "NewPassword123!" }
    });
    expect(changed.status).toBe(200);
    expect(changed.json.data.passwordChanged).toBe(true);

    const oldRefresh = await apiFetch("/api/auth/refresh", { method: "POST", cookie: oldCookie });
    expect(oldRefresh.status).toBe(401);

    const oldLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "bob@example.com", password: "Password123!" }
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "bob@example.com", password: "NewPassword123!" }
    });
    expect(newLogin.status).toBe(200);
  });

  it("reports 200 when database is connected and 503 when database check fails", async () => {
    const ok = await apiFetch("/api/health");
    expect(ok.status).toBe(200);

    const originalAuth = sequelize.authenticate.bind(sequelize);
    sequelize.authenticate = async () => {
      throw new Error("Simulated connection drop");
    };
    try {
      const degraded = await apiFetch("/api/health");
      expect(degraded.status).toBe(503);
      expect(degraded.json.error.code).toBe("DATABASE_UNAVAILABLE");
    } finally {
      sequelize.authenticate = originalAuth;
    }
  });
});
