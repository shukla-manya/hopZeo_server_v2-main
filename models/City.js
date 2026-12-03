const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const City = sequelize.define(
  "City",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    stateId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "states",
        key: "id",
      },
      onDelete: "CASCADE",
      field: "state_id", // 👈 maps model field to DB column
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    tier: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3, // 1=Metro, 2=Tier2, 3=Tier3
    },
  },
  {
    tableName: "cities",
    timestamps: true,
    underscored: true, // makes sure created_at / updated_at are used
    indexes: [
      {
        unique: true,
        fields: ["stateId", "name"],
      },
    ],
  }
);

module.exports = City;
