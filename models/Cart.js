const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Cart = sequelize.define(
  "Cart",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    customer_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      field: "customer_id",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "createdAt", // Explicitly map to createdAt column
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "updatedAt", // Explicitly map to updatedAt column
    },
  },
  {
    tableName: "carts",
    timestamps: true,
    createdAt: "createdAt", // Retain for safety
    updatedAt: "updatedAt", // Retain for safety
  }
);

module.exports = Cart;
