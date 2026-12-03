// models/Warehouse.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Warehouse = sequelize.define(
  "Warehouse",
  {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    warehouse_id: {
      type: DataTypes.STRING(50),
      allowNull: true,
      unique: true,
      comment: "ParcelHub warehouse ID",
    },
    seller_id: {
      type: DataTypes.CHAR(36),
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM("pickup", "return", "storage"),
      allowNull: false,
      defaultValue: "pickup",
    },
    contact_person: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    phone_country_code: {
      type: DataTypes.STRING(8),
      allowNull: true,
      defaultValue: "+91",
    },
    contact_number: {
      type: DataTypes.STRING(32),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: true,
      validate: {
        isEmail: true,
      },
    },
    address_line1: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    address_line2: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    state: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    country: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: "India",
    },
    pincode: {
      type: DataTypes.STRING(10),
      allowNull: true,
    },
    latitude: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    longitude: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    is_default: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    status: {
      type: DataTypes.ENUM("active", "inactive", "pending"),
      defaultValue: "active",
    },
  },
  {
    tableName: "warehouses",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Warehouse;
