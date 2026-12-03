const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const Product = require("./Product");
const CartItem = sequelize.define(
  "CartItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },

    cartId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "carts", key: "id" },
      field: "cartId", // DB column is cartId
    },

    productId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      references: { model: "products", key: "id" },
      field: "productId", // DB column is productId
    },

    storeId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "storeId",
    },

    quantity: { type: DataTypes.INTEGER, allowNull: false },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },

    sellingPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      field: "selling_price",
    },
  },
  {
    tableName: "cart_items",
    timestamps: true,
    createdAt: "createdAt", // <-- use actual DB column
    updatedAt: "updatedAt", // <-- use actual DB column
    underscored: false, // optional, just to avoid snake_case auto-mapping
  }
);
CartItem.belongsTo(Product, { foreignKey: "productId", as: "product" });
module.exports = CartItem;
