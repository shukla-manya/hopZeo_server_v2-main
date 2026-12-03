// models/AdAllocation.js (Sequelize)
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const AdAllocation = sequelize.define(
  "AdAllocation",
  {
    admin_campaign_id: { type: DataTypes.INTEGER, allowNull: false },
    seller_campaign_id: { type: DataTypes.INTEGER, allowNull: false },
    allocated_on: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    allocation_date: { type: DataTypes.DATEONLY, allowNull: false },
    slot_index: { type: DataTypes.INTEGER, allowNull: false },
    status: {
      type: DataTypes.ENUM("active", "paused", "expired"),
      defaultValue: "active",
    },
    rotation_index: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    impressions: { type: DataTypes.INTEGER, defaultValue: 0 },
    clicks: { type: DataTypes.INTEGER, defaultValue: 0 },
    cost: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  },
  {
    tableName: "ad_allocations",
    timestamps: false,
  }
);

module.exports = AdAllocation;
