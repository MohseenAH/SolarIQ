import { describe, expect, it } from "vitest";
import { assertTestDatabaseConfig } from "../src/config/env.js";

describe("isolated test database guard", () => {
  it("rejects execution when NODE_ENV is not test", () => {
    expect(() =>
      assertTestDatabaseConfig({
        NODE_ENV: "development",
        TEST_DB_HOST: "localhost",
        TEST_DB_NAME: "solariq_test",
        TEST_DB_USER: "tester"
      })
    ).toThrow(/NODE_ENV=test/);
  });

  it("rejects test database names that do not end with _test", () => {
    expect(() =>
      assertTestDatabaseConfig({
        NODE_ENV: "test",
        TEST_DB_HOST: "localhost",
        TEST_DB_NAME: "solariq",
        TEST_DB_USER: "tester"
      })
    ).toThrow(/_test/);
  });

  it("rejects missing TEST_DB_* credentials", () => {
    expect(() =>
      assertTestDatabaseConfig({
        NODE_ENV: "test",
        TEST_DB_HOST: "",
        TEST_DB_NAME: "solariq_test",
        TEST_DB_USER: ""
      })
    ).toThrow(/Missing required isolated test DB/);
  });

  it("accepts properly isolated test DB configuration", () => {
    expect(() =>
      assertTestDatabaseConfig({
        NODE_ENV: "test",
        TEST_DB_HOST: "localhost",
        TEST_DB_PORT: "3306",
        TEST_DB_NAME: "solariq_test",
        TEST_DB_USER: "solariq_test_user",
        TEST_DB_DIALECT: "mysql"
      })
    ).not.toThrow();
  });
});
