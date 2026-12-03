// models/Color.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Color = sequelize.define(
  "Color",
  {
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    code: {
      type: DataTypes.STRING(10), // optional HEX code like #FFFFFF
      allowNull: true,
    },
    description: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    tableName: "colors",
    timestamps: false,
  }
);

module.exports = Color;
