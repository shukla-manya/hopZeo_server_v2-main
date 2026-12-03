const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const WishlistItem = require("./WishlistItem");
const Wishlist = sequelize.define(
  "Wishlist",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    customerId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: "customer_id",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "createdAt", // 👈 match DB column
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "updatedAt", // 👈 match DB column
    },
  },
  {
    tableName: "wishlists",
    timestamps: true,
  }
);
Wishlist.hasMany(WishlistItem, { as: "items", foreignKey: "wishlistId" });
module.exports = Wishlist;
