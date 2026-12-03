const { sequelize } = require("../config/database");
const { Sequelize, Op } = require("sequelize");
const Store = require("../models/Store");
const Product = require("../models/Product");
const User = require("../models/User");
const Wallet = require("../models/Wallet"); // agar admin wallet alag table me hai

// --- Helper Function ---
const validateRequired = (value, fieldName) => {
  if (!value || value.toString().trim() === "") {
    throw new Error(`Required field "${fieldName}" is missing or empty.`);
  }
  return value.toString().trim();
};

/* -------------------------------------------------------------
 🟢 GET Admin Dashboard Counts
------------------------------------------------------------- */
const getDashboardCounts = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    // Stores count
    const storesCount = await Store.count({ transaction });

    // Products count
    const productsCount = await Product.count({ transaction });

    // Customers count
    const customersCount = await User.count({
      where: { role: "customer" },
      transaction,
    });


    await transaction.commit();

    res.json({
      success: true,
      counts: {
        stores: storesCount,
        products: productsCount,
        customers: customersCount,
        
      },
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Dashboard counts error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching dashboard counts",
      error: err.message,
    });
  }
};

module.exports = {
  getDashboardCounts,
};
