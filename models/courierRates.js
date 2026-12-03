const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const CourierRate = sequelize.define(
  "CourierRate",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

    courier_company_id: { type: DataTypes.INTEGER, allowNull: false },
    mode: { type: DataTypes.ENUM("Normal", "Air"), allowNull: false },
    weight_category: { type: DataTypes.STRING, allowNull: false },

    zone_id: { type: DataTypes.INTEGER, allowNull: false },

    courier_price: { type: DataTypes.FLOAT, allowNull: true },
    seller_price: { type: DataTypes.FLOAT, allowNull: true },
  },
  {
    tableName: "courier_rates",
    timestamps: true,
  }
);

module.exports = CourierRate;
