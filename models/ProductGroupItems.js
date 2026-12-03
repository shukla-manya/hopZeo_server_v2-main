const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const ProductGroupItem = sequelize.define(
  "ProductGroupItem",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    group_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
  },
  {
    tableName: "product_group_items",
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ["group_id", "product_id"],
      },
    ],
  }
);

module.exports = ProductGroupItem;
