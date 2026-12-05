import { Sequelize } from "sequelize";
import { env } from "./env.js";

export const sequelize = new Sequelize(
  env.db.database || "solariq_unconfigured",
  env.db.username || "unconfigured",
  env.db.password || "",
  {
    host: env.db.host || "localhost",
    port: Number.isInteger(env.db.port) && env.db.port > 0 ? env.db.port : 3306,
    dialect: env.db.dialect === "mysql" ? "mysql" : "mysql",
    logging: false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30_000,
      idle: 10_000
    },
    ...(env.db.ssl
      ? {
          dialectOptions: {
            ssl: {
              rejectUnauthorized: env.db.sslRejectUnauthorized
            }
          }
        }
      : {})
  }
);
