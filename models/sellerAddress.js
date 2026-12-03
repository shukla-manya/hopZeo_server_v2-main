// models/Address.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const SellerAddress = sequelize.define(
  "SellerAddress",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    seller_id: { type: DataTypes.STRING(36), allowNull: false },
    type: {
      type: DataTypes.ENUM("pickup", "return"),
      allowNull: false,
      defaultValue: "pickup",
    },
    nickname: { type: DataTypes.STRING(255), allowNull: false },
    phone_country_code: {
      type: DataTypes.STRING(8),
      allowNull: true,
      defaultValue: "+91",
    },
    contact_number: { type: DataTypes.STRING(32), allowNull: false },
    address_line1: { type: DataTypes.TEXT, allowNull: false },
    address_line2: { type: DataTypes.TEXT, allowNull: true },
    pincode: { type: DataTypes.STRING(10), allowNull: true },
    city: { type: DataTypes.STRING(128), allowNull: true },
    state: { type: DataTypes.STRING(128), allowNull: true },
    is_default: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    seller_address_code: {
      type: DataTypes.STRING(64),
      allowNull: true,
      defaultValue: "0",
    },
  },
  {
    tableName: "addresses",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

module.exports = SellerAddress;
