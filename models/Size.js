const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Size = sequelize.define(
  "Size",
  {
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    tableName: "sizes",
  }
);

module.exports = Size;
