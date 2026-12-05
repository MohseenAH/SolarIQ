import { app } from "./app.js";
import { assertEnvironment, env } from "./config/env.js";
import { sequelize } from "./config/database.js";
assertEnvironment();
sequelize.authenticate().then(() => app.listen(env.port, () => console.log(`Solar Forecast API listening on :${env.port}`))).catch((error) => { console.error("Database connection failed:", error.message); process.exit(1); });
