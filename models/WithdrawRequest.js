const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const Store = require("./Store");

const WithdrawRequest = sequelize.define(
  "WithdrawRequest",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    store_id: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    seller_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    payment_method: {
      type: DataTypes.ENUM("bank_transfer", "cash", "razorpay", "upi"),
      allowNull: false,
    },
    account_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    ifsc_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    account_holder_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    upi_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("pending", "approved", "rejected", "completed"),
      defaultValue: "pending",
    },
    remarks: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    // ✅ NEW FIELD: Transaction ID (Admin enters it when confirming transfer)
    transaction_id: {
      type: DataTypes.STRING(63),
      allowNull: true,
    },
  },
  {
    tableName: "withdraw_requests",
    timestamps: true,
  }
);

// 🔹 Relation
WithdrawRequest.belongsTo(Store, {
  foreignKey: "store_id",
  targetKey: "id",
  as: "Store",
});

module.exports = WithdrawRequest;
