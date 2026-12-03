const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const CampaignWallet = sequelize.define(
  "CampaignWallet",
  {
    vendor_id: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    total_balance: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    total_added: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    total_spent: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    running_ads: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    withdrawable_balance: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
  },
  { tableName: "campaign_wallets" }
);

module.exports = CampaignWallet;
