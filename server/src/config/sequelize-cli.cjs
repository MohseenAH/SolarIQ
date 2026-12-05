require("dotenv").config();

function buildConfig(prefix = "") {
  const host = process.env[`${prefix}DB_HOST`];
  const port = Number(process.env[`${prefix}DB_PORT`] || 3306);
  const database = process.env[`${prefix}DB_NAME`];
  const username = process.env[`${prefix}DB_USER`];
  const password = process.env[`${prefix}DB_PASSWORD`] || null;
  const dialect = process.env[`${prefix}DB_DIALECT`] || "mysql";
  const ssl = process.env[`${prefix}DB_SSL`] === "true";
  const rejectUnauthorized = process.env[`${prefix}DB_SSL_REJECT_UNAUTHORIZED`] !== "false";

  return {
    username,
    password,
    database,
    host,
    port,
    dialect,
    ...(ssl ? { dialectOptions: { ssl: { rejectUnauthorized } } } : {})
  };
}

if (process.env.NODE_ENV === "test") {
  const testDb = process.env.TEST_DB_NAME || "";
  if (!testDb || !testDb.endsWith("_test")) {
    throw new Error(
      `sequelize-cli in test mode requires TEST_DB_NAME ending with "_test" (received "${testDb}").`
    );
  }
}

module.exports = {
  development: buildConfig(""),
  test: buildConfig("TEST_"),
  production: buildConfig("")
};
