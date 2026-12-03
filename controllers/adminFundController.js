// controllers/AdminFundController.js
const AdminFund = require("../models/AdminFund");
const CampaignWallet = require("../models/CampaignWallet");
const WalletTransaction = require("../models/WalletTransactions");
const User = require("../models/User");
const { Sequelize, Op } = require("sequelize");

exports.getAllFunds = async (req, res) => {
  try {
    const { page = 1, limit = 10, vendor_id, from_date, to_date } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {};

    // ✅ Filter by vendor_id (if provided)
    if (vendor_id) {
      whereClause.vendor_id = vendor_id;
    }

    // ✅ Filter by date range (from_date / to_date)
    if (from_date && to_date) {
      whereClause.created_at = {
        [Op.between]: [
          new Date(`${from_date} 00:00:00`),
          new Date(`${to_date} 23:59:59`),
        ],
      };
    } else if (from_date) {
      whereClause.created_at = {
        [Op.gte]: new Date(`${from_date} 00:00:00`),
      };
    } else if (to_date) {
      whereClause.created_at = {
        [Op.lte]: new Date(`${to_date} 23:59:59`),
      };
    }

    // ✅ Fetch all admin funds (paginated)
    const { count, rows } = await AdminFund.findAndCountAll({
      where: whereClause,
      order: [["id", "DESC"]],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });

    // ✅ Send response
    return res.json({
      success: true,
      funds: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (err) {
    console.error("❌ getAllFunds error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.addFund = async (req, res) => {
  const t = await AdminFund.sequelize.transaction();
  try {
    const { vendor_id, amount, mode, reference, notes } = req.body;
    const amt = parseFloat(amount);

    if (!vendor_id)
      return res
        .status(400)
        .json({ success: false, message: "vendor_id is required" });

    if (isNaN(amt) || amt <= 0)
      return res
        .status(400)
        .json({ success: false, message: "Invalid amount" });

    // ✅ Verify if vendor exists
    const vendor = await User.findByPk(vendor_id);
    if (!vendor)
      return res
        .status(404)
        .json({ success: false, message: "Vendor not found" });

    // ✅ Step 1: Record fund
    const fund = await AdminFund.create(
      {
        vendor_id,
        amount: amt.toFixed(2),
        mode,
        reference,
        notes,
      },
      { transaction: t }
    );

    // ✅ Step 2: Update or create campaign wallet
    let wallet = await CampaignWallet.findOne({ where: { vendor_id } });
    if (!wallet) {
      wallet = await CampaignWallet.create(
        {
          vendor_id,
          total_balance: amt.toFixed(2),
          total_added: amt.toFixed(2),
          withdrawable_balance: amt.toFixed(2),
        },
        { transaction: t }
      );
    } else {
      wallet.total_balance = (parseFloat(wallet.total_balance) + amt).toFixed(
        2
      );
      wallet.total_added = (parseFloat(wallet.total_added) + amt).toFixed(2);
      wallet.withdrawable_balance = (
        parseFloat(wallet.withdrawable_balance) + amt
      ).toFixed(2);
      await wallet.save({ transaction: t });
    }

    // ✅ Step 3: Record wallet transaction
    await WalletTransaction.create(
      {
        wallet_id: wallet.id,
        vendor_id,
        transaction_type: "credit",
        source: "admin",
        amount: amt.toFixed(2),
        description: "Funds added by admin",
        status: "completed",
      },
      { transaction: t }
    );

    await t.commit();

    // ✅ Fetch fund with vendor details for response
    const newFund = await AdminFund.findByPk(fund.id, {
      include: [
        {
          model: User,
          as: "seller",
          attributes: ["id", "first_name", "last_name", "email", "phone"],
        },
      ],
    });

    res.json({
      success: true,
      message: "Funds added successfully",
      fund: newFund,
    });
  } catch (err) {
    await t.rollback();
    console.error("❌ addFund error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.addSpend = async (req, res) => {
  const t = await AdminFund.sequelize.transaction();
  try {
    const { vendor_id, amount } = req.body;
    const amt = parseFloat(amount);

    if (!vendor_id)
      return res
        .status(400)
        .json({ success: false, message: "vendor_id is required" });

    if (isNaN(amt) || amt <= 0)
      return res
        .status(400)
        .json({ success: false, message: "Invalid amount" });

    const vendor = await User.findByPk(vendor_id);
    if (!vendor)
      return res
        .status(404)
        .json({ success: false, message: "Vendor not found" });

    const wallet = await CampaignWallet.findOne({ where: { vendor_id } });
    if (!wallet)
      return res
        .status(404)
        .json({ success: false, message: "Wallet not found" });

    if (parseFloat(wallet.total_balance) < amt)
      return res
        .status(400)
        .json({ success: false, message: "Insufficient wallet balance" });

    wallet.total_balance = (parseFloat(wallet.total_balance) - amt).toFixed(2);
    wallet.total_spent = (parseFloat(wallet.total_spent) + amt).toFixed(2);
    await wallet.save({ transaction: t });

    await WalletTransaction.create(
      {
        wallet_id: wallet.id,
        vendor_id,
        transaction_type: "debit",
        source: "admin",
        amount: amt.toFixed(2),
        description: "Spend deducted by admin",
        status: "completed",
      },
      { transaction: t }
    );

    const fund = await AdminFund.create(
      {
        vendor_id,
        amount: amt.toFixed(2),
        mode: "spend",
        notes: "Spend deducted by admin",
      },
      { transaction: t }
    );

    await t.commit();
    return res.json({
      success: true,
      message: "Spend added successfully",
      spend: fund,
    });
  } catch (err) {
    await t.rollback();
    console.error("❌ addSpend error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.getFundById = async (req, res) => {
  try {
    const fund = await AdminFund.findByPk(req.params.id, {
      include: [
        {
          model: User,
          as: "seller",
          attributes: ["id", "first_name", "last_name", "email", "phone"],
        },
      ],
    });
    if (!fund)
      return res
        .status(404)
        .json({ success: false, message: "Fund not found" });
    res.json({ success: true, fund });
  } catch (err) {
    console.error("❌ getFundById error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateFund = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, mode, reference, notes } = req.body;

    const fund = await AdminFund.findByPk(id);
    if (!fund)
      return res
        .status(404)
        .json({ success: false, message: "Fund not found" });

    fund.amount = amount || fund.amount;
    fund.mode = mode || fund.mode;
    fund.reference = reference || fund.reference;
    fund.notes = notes || fund.notes;

    await fund.save();

    res.json({ success: true, message: "Fund updated successfully", fund });
  } catch (err) {
    console.error("❌ updateFund error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteFund = async (req, res) => {
  try {
    const { id } = req.params;
    const fund = await AdminFund.findByPk(id);
    if (!fund)
      return res
        .status(404)
        .json({ success: false, message: "Fund not found" });

    await fund.destroy();
    res.json({ success: true, message: "Fund deleted successfully" });
  } catch (err) {
    console.error("❌ deleteFund error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
