import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { app } from "../src/app.js";

let server;
let baseUrl;

beforeAll(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

describe("Express app security, CORS, CSRF and error handling", () => {
  test("rejects alien CORS origin with 403 CORS_ORIGIN_FORBIDDEN", async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil.example.com" }
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("CORS_ORIGIN_FORBIDDEN");
  });

  test("enforces trusted browser Origin and JSON Content-Type on auth mutations", async () => {
    const missingOrigin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@example.com", password: "password123" })
    });
    expect(missingOrigin.status).toBe(403);
    expect((await missingOrigin.json()).error.code).toBe("FORBIDDEN_ORIGIN");

    const nonJson = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:5173",
        "Content-Type": "text/plain"
      },
      body: "hello"
    });
    expect(nonJson.status).toBe(415);
    expect((await nonJson.json()).error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  test("returns field-level validation errors on invalid registration payload", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        Origin: "http://localhost:5173",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name: "A", email: "not-an-email", password: "short" })
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toBeDefined();
    expect(body.error.fields.name).toBeTruthy();
    expect(body.error.fields.email).toBeTruthy();
    expect(body.error.fields.password).toBeTruthy();
  });

  test("returns safe 503 DATABASE_UNAVAILABLE on /api/health when DB is unreachable", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(body.error.message).toMatch(/Database service is currently unavailable/i);
  });
});
