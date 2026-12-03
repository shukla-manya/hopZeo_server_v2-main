const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const State = require("./State");
const City = require("./City");

const Pincode = sequelize.define(
  "Pincode",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

    stateId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "states", key: "id" },
    },

    cityId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "cities", key: "id" },
    },

    code: { type: DataTypes.STRING(10), allowNull: false },
  },
  {
    tableName: "pincodes",
    timestamps: true,
    indexes: [{ unique: true, fields: ["stateId", "cityId", "code"] }],
  }
);

// Associations

module.exports = Pincode;
