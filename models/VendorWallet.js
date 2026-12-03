const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const VendorWallet = sequelize.define(
  "VendorWallet",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    vendor_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    total_earned: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    total_withdrawn: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    withdrawable_balance: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    pending_amount: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    total_tax: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    total_commission: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
    total_delivery_charge: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },
  },
  {
    tableName: "vendor_wallets", // ✅ explicitly specify table name
    timestamps: false, // if you don’t want Sequelize to auto-add createdAt/updatedAt
  }
);

module.exports = VendorWallet;
