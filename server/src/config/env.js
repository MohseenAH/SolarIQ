import "dotenv/config";

function parsePositiveInt(raw, name, fallback) {
  const value = raw === undefined || raw === "" ? fallback : Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

function parseNonNegativeInt(raw, name, fallback) {
  const value = raw === undefined || raw === "" ? fallback : Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer.`);
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV || "development";
const isTest = nodeEnv === "test";

function readDbConfig() {
  if (isTest) {
    return {
      host: process.env.TEST_DB_HOST || "",
      port: Number(process.env.TEST_DB_PORT || 3306),
      database: process.env.TEST_DB_NAME || "",
      username: process.env.TEST_DB_USER || "",
      password: process.env.TEST_DB_PASSWORD || "",
      dialect: process.env.TEST_DB_DIALECT || "mysql",
      ssl: process.env.TEST_DB_SSL === "true",
      sslRejectUnauthorized: process.env.TEST_DB_SSL_REJECT_UNAUTHORIZED !== "false"
    };
  }
  return {
    host: process.env.DB_HOST || "",
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || "",
    username: process.env.DB_USER || "",
    password: process.env.DB_PASSWORD || "",
    dialect: process.env.DB_DIALECT || "mysql",
    ssl: process.env.DB_SSL === "true",
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false"
  };
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  isTest,
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS ?? (nodeEnv === "production" ? 1 : 0)),
  db: readDbConfig(),
  accessSecret: process.env.JWT_SECRET || "",
  accessExpiresIn: process.env.JWT_EXPIRES_IN || "15m",
  refreshSecret: process.env.JWT_REFRESH_SECRET || "",
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  weatherApiKey: process.env.WEATHER_API_KEY || "",
  clientOrigins: (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
  weatherTtlMs: Number(process.env.WEATHER_SNAPSHOT_TTL_MINUTES || 20) * 60_000
};

export function assertTestDatabaseConfig(sourceEnv = process.env) {
  if (sourceEnv.NODE_ENV !== "test") {
    throw new Error("Isolated test database requires NODE_ENV=test.");
  }
  const missing = ["TEST_DB_HOST", "TEST_DB_NAME", "TEST_DB_USER"].filter(
    (key) => !sourceEnv[key] || !String(sourceEnv[key]).trim()
  );
  if (missing.length) {
    throw new Error(`Missing required isolated test DB environment variables: ${missing.join(", ")}`);
  }
  const dbName = String(sourceEnv.TEST_DB_NAME).trim();
  if (!dbName.endsWith("_test")) {
    throw new Error(`TEST_DB_NAME must end with "_test" (received "${dbName}").`);
  }
  const dialect = sourceEnv.TEST_DB_DIALECT || "mysql";
  if (dialect !== "mysql") {
    throw new Error(`TEST_DB_DIALECT must be "mysql" (received "${dialect}").`);
  }
  parsePositiveInt(sourceEnv.TEST_DB_PORT, "TEST_DB_PORT", 3306);
}

export function assertEnvironment() {
  if (!["development", "test", "production"].includes(env.nodeEnv)) {
    throw new Error(`Unsupported NODE_ENV: ${env.nodeEnv}`);
  }
  const port = parsePositiveInt(process.env.PORT, "PORT", 5000);
  if (port > 65535) throw new Error("PORT must be <= 65535.");
  const hops = parseNonNegativeInt(
    process.env.TRUST_PROXY_HOPS,
    "TRUST_PROXY_HOPS",
    env.nodeEnv === "production" ? 1 : 0
  );
  if (hops > 10) throw new Error("TRUST_PROXY_HOPS must be <= 10.");

  parsePositiveInt(process.env.WEATHER_SNAPSHOT_TTL_MINUTES, "WEATHER_SNAPSHOT_TTL_MINUTES", 20);

  if (env.isTest) {
    assertTestDatabaseConfig(process.env);
  } else {
    const missingDb = ["DB_HOST", "DB_NAME", "DB_USER"].filter((key) => !process.env[key]);
    if (missingDb.length) {
      throw new Error(`Missing required database environment variables: ${missingDb.join(", ")}`);
    }
    const dbPort = parsePositiveInt(process.env.DB_PORT, "DB_PORT", 3306);
    if (dbPort > 65535) throw new Error("DB_PORT must be <= 65535.");
    if (env.db.dialect !== "mysql") {
      throw new Error(`DB_DIALECT must be "mysql" (received "${env.db.dialect}").`);
    }
  }

  const missingSecrets = ["JWT_SECRET", "JWT_REFRESH_SECRET"].filter((key) => !process.env[key]);
  if (missingSecrets.length) {
    throw new Error(`Missing required JWT environment variables: ${missingSecrets.join(", ")}`);
  }
  if (env.accessSecret.length < 32 || env.refreshSecret.length < 32) {
    throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters.");
  }
  if (env.accessSecret === env.refreshSecret) {
    throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be distinct.");
  }
}
