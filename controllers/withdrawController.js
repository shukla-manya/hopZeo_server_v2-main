const WithdrawRequest = require("../models/WithdrawRequest");
const { sequelize } = require("../config/database");
const { Sequelize } = require("sequelize");
const Store = require("../models/Store");
const User = require("../models/User");
const WithdrawHistory = require("../models/WithdrawHistory");
const { Parser } = require("json2csv");
const { Op } = require("sequelize"); // top me import add karna

// --- Helper Function ---
const validateRequired = (value, fieldName) => {
  if (!value || value.toString().trim() === "") {
    throw new Error(`Required field "${fieldName}" is missing or empty.`);
  }
  return value.toString().trim();
};

WithdrawRequest.belongsTo(Store, { foreignKey: "store_id" });

/* -------------------------------------------------------------
 🟢 CREATE Withdraw Request
------------------------------------------------------------- */
const createWithdrawRequest = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const {
      store_id,
      amount,
      payment_method,
      account_number,
      ifsc_code,
      account_holder_name,
      upi_id,
      seller_id,
      transaction_id, // ✅ optional
    } = req.body;

    validateRequired(store_id, "store_id");
    validateRequired(amount, "amount");
    validateRequired(payment_method, "payment_method");

    const newRequest = await WithdrawRequest.create(
      {
        store_id,
        seller_id,
        amount,
        payment_method,
        status: "pending",
        account_number,
        ifsc_code,
        account_holder_name,
        upi_id,
        transaction_id: transaction_id || null, // ✅ store if provided
      },
      { transaction }
    );

    await transaction.commit();

    res.json({
      success: true,
      message: "Withdraw request created successfully",
      data: newRequest,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Withdraw create error:", err);
    res.status(500).json({
      success: false,
      message: "Error creating withdraw request",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🟡 GET Withdraw Requests (by Store)
------------------------------------------------------------- */
const getWithdrawRequestsByStore = async (req, res) => {
  try {
    const { store_id } = req.params;
    validateRequired(store_id, "store_id");

    const requests = await WithdrawRequest.findAll({
      where: { store_id },
      order: [["createdAt", "DESC"]],
    });

    if (!requests.length) {
      return res.status(404).json({
        success: false,
        message: "No withdraw requests found for this store",
      });
    }

    res.json({
      success: true,
      data: requests,
    });
  } catch (err) {
    console.error("Fetch withdraw requests error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching withdraw requests",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🟢 GET ALL Withdraw Requests (Paginated)
------------------------------------------------------------- */
const getAllWithdrawRequests = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search ? req.query.search.trim() : "";
    const status = req.query.status || "";

    // Base condition
    const where = {};
    if (status) where.status = status;

    // Search filter
    const searchConditions = [];
    if (search) {
      const numericSearch = Number(search);
      const conditions = [
        { account_number: { [Op.iLike]: `%${search}%` } },
        { account_holder_name: { [Op.iLike]: `%${search}%` } },
        { transaction_id: { [Op.iLike]: `%${search}%` } },
      ];
      if (!isNaN(numericSearch)) conditions.push({ seller_id: numericSearch });
      where[Op.or] = conditions;
    }

    const requests = await WithdrawRequest.findAndCountAll({
      where: {
        ...where,
        ...(searchConditions.length > 0 ? { [Op.or]: searchConditions } : {}),
      },
      include: [
        {
          model: Store,
          attributes: ["name"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    const totalPages = Math.ceil(requests.count / limit);

    const data = requests.rows.map((r) => ({
      id: r.id,
      store_id: r.store_id,
      seller_id: r.seller_id,
      amount: r.amount,
      payment_method: r.payment_method,
      status: r.status.toLowerCase(),
      transaction_id: r.transaction_id || "",
      createdAt: r.createdAt,
      account_number: r.account_number,
      ifsc_code: r.ifsc_code,
      account_holder_name: r.account_holder_name,
      upi_id: r.upi_id,
      store_name: r.Store ? r.Store.name : "Unknown Store",
    }));

    res.json({
      success: true,
      data,
      totalPages,
      currentPage: page,
      totalItems: requests.count,
      message: data.length === 0 ? "No data found" : undefined,
    });
  } catch (err) {
    console.error("Fetch withdraw requests error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching withdraw requests",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🔴 DELETE Withdraw Request
------------------------------------------------------------- */
const deleteWithdrawRequest = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    validateRequired(id, "id");

    const request = await WithdrawRequest.findOne({
      where: { id },
      transaction,
    });

    if (!request) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Withdraw request not found",
      });
    }

    await request.destroy({ transaction });
    await transaction.commit();

    res.json({
      success: true,
      message: "Withdraw request deleted successfully",
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Delete withdraw request error:", err);
    res.status(500).json({
      success: false,
      message: "Error deleting withdraw request",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🟠 UPDATE Withdraw Status (with optional transaction_id)
------------------------------------------------------------- */
const updateWithdrawStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { status, transaction_id } = req.body;

    validateRequired(id, "id");
    validateRequired(status, "status");

    const request = await WithdrawRequest.findByPk(id);

    if (!request) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: "Withdraw request not found",
      });
    }

    await request.update(
      {
        status,
        ...(transaction_id ? { transaction_id } : {}), // ✅ update if provided
      },
      { transaction }
    );

    await transaction.commit();

    res.json({
      success: true,
      message: `Withdraw request status updated to ${status}`,
      data: request,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Withdraw status update error:", err);
    res.status(500).json({
      success: false,
      message: "Error updating withdraw request status",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🧹 BULK DELETE Withdraw Requests
------------------------------------------------------------- */
const bulkDeleteWithdrawRequests = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No IDs provided for deletion",
      });
    }

    await WithdrawRequest.destroy({ where: { id: ids }, transaction });

    await transaction.commit();
    res.json({
      success: true,
      message: `${ids.length} withdraw requests deleted successfully.`,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Bulk delete error:", err);
    res.status(500).json({
      success: false,
      message: "Error during bulk delete",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🟢 BULK STATUS UPDATE
------------------------------------------------------------- */
const bulkUpdateWithdrawStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { ids, status, transaction_id } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No IDs provided for status update",
      });
    }
    if (!status) {
      return res.status(400).json({
        success: false,
        message: "No status provided",
      });
    }

    await WithdrawRequest.update(
      { status, ...(transaction_id ? { transaction_id } : {}) },
      { where: { id: ids }, transaction }
    );

    await transaction.commit();
    res.json({
      success: true,
      message: `${ids.length} withdraw requests updated to "${status}"`,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Bulk status update error:", err);
    res.status(500).json({
      success: false,
      message: "Error updating withdraw status in bulk",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 🟩 BULK APPROVE Withdraws with Transaction ID + History
------------------------------------------------------------- */
const bulkApproveWithdraw = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { ids, transaction_id } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0)
      return res
        .status(400)
        .json({ success: false, message: "No IDs provided" });

    if (!transaction_id)
      return res
        .status(400)
        .json({ success: false, message: "Transaction ID required" });

    const requests = await WithdrawRequest.findAll({
      where: { id: ids },
      transaction,
    });

    if (requests.length === 0) {
      await transaction.rollback();
      return res
        .status(404)
        .json({ success: false, message: "No withdraw requests found" });
    }

    // ✅ Insert History Records
    const historyData = requests.map((r) => ({
      vendor_id: r.store_id,
      seller_id: r.seller_id,
      amount: r.amount,
      status: "completed",
      transaction_date: new Date(),
      transaction_id,
      account_number: r.account_number,
      ifsc_code: r.ifsc_code,
      account_holder_name: r.account_holder_name,
    }));

    await WithdrawHistory.bulkCreate(historyData, { transaction });

    // ✅ Update WithdrawRequest
    await WithdrawRequest.update(
      { status: "completed", transaction_id },
      { where: { id: ids }, transaction }
    );

    await transaction.commit();
    res.json({
      success: true,
      message: `${ids.length} withdraw requests approved successfully.`,
      transaction_id,
    });
  } catch (err) {
    await transaction.rollback();
    console.error("Bulk approve error:", err);
    res.status(500).json({
      success: false,
      message: "Error processing bulk approve",
      error: err.message,
    });
  }
};

/* -------------------------------------------------------------
 📦 EXPORT Withdraw CSV (includes Transaction ID)
------------------------------------------------------------- */
const exportWithdrawCSV = async (req, res) => {
  try {
    const withdraws = await WithdrawRequest.findAll({
      include: [
        {
          model: Store,
          as: "Store",
          attributes: ["name"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const data = withdraws.map((w) => ({
      ID: w.id,
      StoreName: w.Store ? w.Store.name : "Unknown Store",
      SellerID: w.seller_id,
      Amount: w.amount,
      PaymentMethod: w.payment_method,
      Status: w.status,
      TransactionID: w.transaction_id || "", // ✅ Added here
      AccountHolderName: w.account_holder_name,
      AccountNumber: w.account_number,
      IFSC: w.ifsc_code,
      CreatedAt: w.createdAt,
    }));

    const parser = new Parser();
    const csv = parser.parse(data);

    res.header("Content-Type", "text/csv");
    res.attachment("withdraw_requests.csv");
    res.send(csv);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to export CSV" });
  }
};

/* -------------------------------------------------------------
 🚀 EXPORT
------------------------------------------------------------- */
module.exports = {
  createWithdrawRequest,
  getWithdrawRequestsByStore,
  getAllWithdrawRequests,
  deleteWithdrawRequest,
  updateWithdrawStatus,
  bulkDeleteWithdrawRequests,
  bulkUpdateWithdrawStatus,
  bulkApproveWithdraw,
  exportWithdrawCSV,
};
