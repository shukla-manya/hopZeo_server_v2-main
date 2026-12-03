const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const CourierRate = require("./courierRates");

const CourierCompany = sequelize.define(
  "CourierCompany",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING, unique: true, allowNull: false },
  },
  {
    tableName: "courier_companies",
    timestamps: true,
  }
);

module.exports = CourierCompany;
