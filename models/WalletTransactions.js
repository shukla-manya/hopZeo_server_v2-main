const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const WalletTransaction = sequelize.define(
  "WalletTransaction",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    wallet_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    vendor_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    transaction_type: {
      type: DataTypes.ENUM("credit", "debit"),
      allowNull: false,
    },
    source: {
      type: DataTypes.ENUM(
        "vendor",
        "account",
        "ad",
        "withdrawal",
        "refund",
        "admin"
      ),
      allowNull: true,
      defaultValue: "account",
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    transaction_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "completed", "failed"),
      allowNull: true,
      defaultValue: "completed",
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "wallet_transactions",
    timestamps: false,
  }
);

module.exports = WalletTransaction;
