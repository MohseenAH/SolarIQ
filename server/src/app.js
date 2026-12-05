import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { sequelize } from "./config/database.js";
import { api } from "./routes/index.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { noStore } from "./middleware/security.js";

export const app = express();

if (env.trustProxyHops > 0) {
  app.set("trust proxy", env.trustProxyHops);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.clientOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(
        Object.assign(new Error("Origin not allowed by CORS."), {
          status: 403,
          code: "CORS_ORIGIN_FORBIDDEN"
        })
      );
    },
    credentials: true
  })
);
app.use(
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res, next) => {
  try {
    await sequelize.authenticate();
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: { status: "ok", database: "connected" } });
  } catch (error) {
    next(Object.assign(error, { status: 503, code: "DATABASE_UNAVAILABLE" }));
  }
});

app.use("/api", noStore, api);
app.use(notFound);
app.use(errorHandler);
