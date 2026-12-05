import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertEnvironment, assertTestDatabaseConfig } from "../src/config/env.js";
import { sequelize } from "../src/config/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "..");

export function runTestMigrations(direction = "up") {
  assertTestDatabaseConfig(process.env);
  assertEnvironment();
  const cmd = direction === "down" ? "db:migrate:undo:all" : "db:migrate";
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  execFileSync(npxCmd, ["sequelize-cli", cmd, "--config", "src/config/sequelize-cli.cjs"], {
    cwd: serverRoot,
    env: { ...process.env, NODE_ENV: "test" },
    stdio: "pipe"
  });
}

export async function setupIsolatedTestDb() {
  assertTestDatabaseConfig(process.env);
  assertEnvironment();
  runTestMigrations("up");
  await sequelize.authenticate();
}

export async function resetIsolatedTestDb() {
  assertTestDatabaseConfig(process.env);
  const queryInterface = sequelize.getQueryInterface();
  await sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    for (const table of ["forecasts", "weather_snapshots", "solar_panels", "locations", "users"]) {
      await queryInterface.bulkDelete(table, null, { truncate: true, restartIdentity: true });
    }
  } finally {
    await sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

export async function teardownIsolatedTestDb() {
  await sequelize.close();
}
