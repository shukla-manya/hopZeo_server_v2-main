const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const CampainTransactions = sequelize.define("CampainTransactions", {
  wallet_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  vendor_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM("add", "spend", "withdraw", "refund"),
    allowNull: false,
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  balance_after: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
  },
});

module.exports = CampainTransactions;
