const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const RecentlyViewed = sequelize.define(
  "RecentlyViewed",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      field: "user_id",
    },
    productId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "products",
        key: "id",
      },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      field: "product_id",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "created_at",
    },
    viewedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "viewed_at",
    },
  },
  {
    tableName: "recently_viewed",
    underscored: true,
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ["user_id", "product_id"],
        name: "user_product_unique",
      },
    ],
  }
);

module.exports = RecentlyViewed;
