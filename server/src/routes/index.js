import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as auth from "../controllers/auth-controller.js";
import * as resource from "../controllers/resource-controller.js";
import { authenticate } from "../middleware/auth.js";
import { requireTrustedBrowserMutation } from "../middleware/security.js";

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Try again later."
    }
  }
});

const crudRoutes = (router, handlers) =>
  router
    .post("/", handlers.create)
    .get("/", handlers.list)
    .get("/:id", handlers.get)
    .put("/:id", handlers.update)
    .delete("/:id", handlers.remove);

export const api = Router();

const authRouter = Router();
authRouter
  .post("/register", authLimiter, requireTrustedBrowserMutation, auth.register)
  .post("/login", authLimiter, requireTrustedBrowserMutation, auth.login)
  .post("/refresh", authLimiter, requireTrustedBrowserMutation, auth.refresh)
  .post("/logout", requireTrustedBrowserMutation, auth.logout)
  .get("/me", authenticate, auth.me);
api.use("/auth", authRouter);

const locations = Router();
crudRoutes(locations, resource.locations);
api.use("/locations", authenticate, locations);

const panels = Router();
crudRoutes(panels, resource.panels);
api.use("/panels", authenticate, panels);

api
  .get("/users/me", authenticate, auth.me)
  .put("/users/me", authenticate, resource.updateUser);

api
  .post("/forecasts/generate", authenticate, resource.generateForecast)
  .post("/forecasts/generate-five-day", authenticate, resource.generateFiveDayForecast)
  .get("/forecasts", authenticate, resource.listForecasts)
  .get("/forecasts/:id", authenticate, resource.getForecast);

api
  .get("/dashboard/summary", authenticate, resource.dashboardSummary)
  .get("/dashboard/forecast", authenticate, resource.dashboardForecast)
  .get("/dashboard/energy", authenticate, resource.dashboardEnergy);
