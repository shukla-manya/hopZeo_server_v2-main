const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Bank = sequelize.define(
  "Bank",
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },
    store_id: {
      type: DataTypes.STRING, 
      allowNull: false,
      unique: true, 
    },

    bank_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    account_holder_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    beneficiary_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    account_type: {
      type: DataTypes.ENUM("Savings", "Current"),
      defaultValue: "Savings",
    },
    bank_account_number: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    ifsc_code: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    gst_url: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    pan_url: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    canceled_check_url: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: "banks",
    timestamps: true,
  }
);

module.exports = Bank;
