const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const SellerRemittance = sequelize.define(
  "SellerRemittance",
  {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },

    sellerId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "seller_id",
    },

    cycleDate: {
      type: DataTypes.STRING,
      allowNull: false,
      field: "cycle_date",
    },

    remittanceId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: "remittance_id",
    },
    totalDeliveryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "total_delivery_count",
    },

    totalCODRemittanceAmt: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: "total_cod_remittance_amt",
    },

    totalExpenses: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: "total_expenses",
    },

    amountTransferredToSeller: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: "amount_transferred_to_seller",
    },

    amtTransferredToNextCycle: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      field: "amt_transferred_to_next_cycle_or_wallet",
    },

    pendingSpendsPayment: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      field: "pending_spends_payment",
    },

    bankAccountNumber: {
      type: DataTypes.STRING,
      allowNull: false,
      field: "bank_account_number",
    },

    utr: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    paymentDate: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    paymentScheduledDate: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    settlementStatus: {
      type: DataTypes.ENUM("PENDING", "PROCESSING", "COMPLETED"),
      defaultValue: "PENDING",
    },
  },
  {
    tableName: "seller_remittances",
    timestamps: true,
    underscored: true,
  }
);

module.exports = SellerRemittance;
