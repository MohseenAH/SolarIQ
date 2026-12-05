import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const User = sequelize.define(
  "User",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(254), allowNull: false, unique: true },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    refreshTokenHash: { type: DataTypes.STRING, allowNull: true }
  },
  { tableName: "users", underscored: true }
);

export const Location = sequelize.define(
  "Location",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    city: DataTypes.STRING(120),
    state: DataTypes.STRING(120),
    country: DataTypes.STRING(120),
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: false },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: false },
    timezone: { type: DataTypes.STRING(64), allowNull: false }
  },
  { tableName: "locations", underscored: true }
);

export const SolarPanel = sequelize.define(
  "SolarPanel",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    capacityKw: { type: DataTypes.DECIMAL(8, 3), allowNull: false },
    panelType: { type: DataTypes.STRING(80), allowNull: false },
    efficiency: { type: DataTypes.DECIMAL(5, 4), allowNull: false },
    tiltAngle: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    azimuthAngle: { type: DataTypes.DECIMAL(6, 2), allowNull: false }
  },
  { tableName: "solar_panels", underscored: true }
);

export const WeatherSnapshot = sequelize.define(
  "WeatherSnapshot",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    locationId: { type: DataTypes.INTEGER, allowNull: false },
    temperature: { type: DataTypes.DECIMAL(6, 2), allowNull: false },
    cloudCover: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    humidity: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
    windSpeed: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
    condition: DataTypes.STRING(120),
    capturedAt: { type: DataTypes.DATE, allowNull: false }
  },
  { tableName: "weather_snapshots", underscored: true, updatedAt: false }
);

export const Forecast = sequelize.define(
  "Forecast",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    locationId: { type: DataTypes.INTEGER, allowNull: false },
    solarPanelId: { type: DataTypes.INTEGER, allowNull: false },
    forecastDate: { type: DataTypes.DATEONLY, allowNull: false },
    irradiance: { type: DataTypes.DECIMAL(8, 2), allowNull: false },
    adjustedIrradiance: { type: DataTypes.DECIMAL(8, 2), allowNull: false },
    temperature: { type: DataTypes.DECIMAL(6, 2), allowNull: false },
    cloudCover: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    predictedEnergyKwh: { type: DataTypes.DECIMAL(10, 3), allowNull: false },
    factors: { type: DataTypes.JSON, allowNull: false }
  },
  { tableName: "forecasts", underscored: true }
);

User.hasMany(Location, { foreignKey: "userId", onDelete: "CASCADE" });
Location.belongsTo(User, { foreignKey: "userId" });
User.hasMany(SolarPanel, { foreignKey: "userId", onDelete: "CASCADE" });
SolarPanel.belongsTo(User, { foreignKey: "userId" });
Location.hasMany(WeatherSnapshot, { foreignKey: "locationId", onDelete: "CASCADE" });
WeatherSnapshot.belongsTo(Location, { foreignKey: "locationId" });
User.hasMany(Forecast, { foreignKey: "userId", onDelete: "CASCADE" });
Location.hasMany(Forecast, { foreignKey: "locationId", onDelete: "CASCADE" });
SolarPanel.hasMany(Forecast, { foreignKey: "solarPanelId", onDelete: "RESTRICT" });
Forecast.belongsTo(User, { foreignKey: "userId" });
Forecast.belongsTo(Location, { foreignKey: "locationId" });
Forecast.belongsTo(SolarPanel, { foreignKey: "solarPanelId" });
