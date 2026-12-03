// controllers/withdrawHistoryController.js
const WithdrawHistory = require("../models/WithdrawHistory");
const { sequelize } = require("../config/database");

// --- Helper ---
const validateRequired = (value, fieldName) => {
  if (!value || value.toString().trim() === "") {
    throw new Error(`Required field "${fieldName}" is missing or empty.`);
  }
  return value.toString().trim();
};

// --- Create Withdraw History ---
const createWithdrawHistory = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { vendor_id, amount, status, transaction_date } = req.body;

    validateRequired(vendor_id, "vendor_id");
    validateRequired(amount, "amount");

    const newHistory = await WithdrawHistory.create(
      {
        vendor_id,
        amount,
        status: status || "pending",
        transaction_date: transaction_date || new Date(),
      },
      { transaction }
    );

    await transaction.commit();

    res.json({
      success: true,
      message: "Withdraw history created successfully",
      data: newHistory,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Create withdraw history error:", err);
    res.status(500).json({
      success: false,
      message: "Error creating withdraw history",
      error: err.message,
    });
  }
};

// --- Get All Withdraw History ---
const getAllWithdrawHistory = async (req, res) => {
  try {
    // ✅ Query params for pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    // ✅ Total count
    const totalItems = await WithdrawHistory.count();

    // ✅ Fetch paginated data
    const history = await WithdrawHistory.findAll({
      order: [["transaction_date", "DESC"]],
      limit,
      offset,
    });

    const totalPages = Math.ceil(totalItems / limit);

    // Map for frontend
    const data = history.map((h) => ({
      id: h.id,
      vendor_id: h.vendor_id,
      amount: h.amount,
      transaction_date: h.transaction_date,
    }));

    res.json({
      success: true,
      data,
      totalPages,
      currentPage: page,
      totalItems,
    });
  } catch (err) {
    console.error("Fetch withdraw history error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching withdraw history",
      error: err.message,
    });
  }
};

// --- Update Withdraw History ---
const updateWithdrawHistory = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { amount, status, transaction_date } = req.body;

    validateRequired(id, "id");

    const history = await WithdrawHistory.findByPk(id);

    if (!history) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Withdraw history not found",
      });
    }

    await history.update(
      { amount, status, transaction_date },
      { transaction }
    );

    await transaction.commit();

    res.json({
      success: true,
      message: "Withdraw history updated successfully",
      data: history,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Update withdraw history error:", err);
    res.status(500).json({
      success: false,
      message: "Error updating withdraw history",
      error: err.message,
    });
  }
};

// --- Delete Withdraw History ---
const deleteWithdrawHistory = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;

    validateRequired(id, "id");

    const history = await WithdrawHistory.findByPk(id);

    if (!history) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Withdraw history not found",
      });
    }

    await history.destroy({ transaction });
    await transaction.commit();

    res.json({
      success: true,
      message: "Withdraw history deleted successfully",
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Delete withdraw history error:", err);
    res.status(500).json({
      success: false,
      message: "Error deleting withdraw history",
      error: err.message,
    });
  }
};

module.exports = {
  createWithdrawHistory,
  getAllWithdrawHistory,
  updateWithdrawHistory,
  deleteWithdrawHistory,
};
