const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const AdminFund = sequelize.define(
  "AdminFund",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    vendor_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    mode: {
      type: DataTypes.ENUM("cash", "online", "bank_transfer", "upi","spend"),
      allowNull: true,
      defaultValue: null,
    },

    reference: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "admin_funds",
    timestamps: false,
  }
);

module.exports = AdminFund;
