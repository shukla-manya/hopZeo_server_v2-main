const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const Wishlist = require("./Wishlist");
const Product = require("./Product");
const WishlistItem = sequelize.define(
  "WishlistItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    wishlistId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "wishlistId",
    },
    productId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "productId",
    },
    storeId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "storeId",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "createdAt", // 👈 match DB
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "updatedAt", // 👈 match DB
    },
  },
  {
    tableName: "wishlist_items",
    timestamps: true,
  }
);

// Associations
WishlistItem.belongsTo(Product, { as: "product", foreignKey: "productId" });
module.exports = WishlistItem;
