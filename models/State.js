const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const State = sequelize.define(
  "State",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
  },
  {
    tableName: "states",
    timestamps: true,
  }
);

module.exports = State;
