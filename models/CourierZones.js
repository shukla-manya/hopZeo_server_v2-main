const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const CourierRate = require("./courierRates");

const Zone = sequelize.define(
  "Zone",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
  },
  {
    tableName: "zones",
    timestamps: true,
  }
);

module.exports = Zone;
