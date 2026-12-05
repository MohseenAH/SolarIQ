"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn("weather_snapshots", "humidity", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: true
    });
    await queryInterface.changeColumn("weather_snapshots", "wind_speed", {
      type: Sequelize.DECIMAL(6, 2),
      allowNull: true
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      "UPDATE weather_snapshots SET humidity = 0 WHERE humidity IS NULL"
    );
    await queryInterface.sequelize.query(
      "UPDATE weather_snapshots SET wind_speed = 0 WHERE wind_speed IS NULL"
    );
    await queryInterface.changeColumn("weather_snapshots", "humidity", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false
    });
    await queryInterface.changeColumn("weather_snapshots", "wind_speed", {
      type: Sequelize.DECIMAL(6, 2),
      allowNull: false
    });
  }
};
