const { WalletTransaction, VendorWallet } = require("../models");
const CampaignWallet = require("../models/CampaignWallet");
const { Sequelize } = require("sequelize");

exports.getWalletSummary = async (req, res) => {
  console.log("Connected DB:", CampaignWallet.sequelize.config.database);
  console.log(
    "Tables visible to Sequelize:",
    await CampaignWallet.sequelize.getQueryInterface().showAllTables()
  );

  try {
    const { vendor_id } = req.params;
    const wallet = await CampaignWallet.findOne({ where: { vendor_id } });
    console.log(wallet);
    if (!wallet)
      return res
        .status(404)
        .json({ success: false, message: "Wallet not found" });
    res.json({ success: true, wallet });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addMoney = async (req, res) => {
  try {
    const { vendor_id, amount, transaction_type, transaction_id } = req.body;
    const amt = parseFloat(amount);

    if (isNaN(amt) || amt <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid amount" });
    }

    let wallet = await CampaignWallet.findOne({ where: { vendor_id } });

    if (!wallet) {
      wallet = await CampaignWallet.create({
        vendor_id,
        total_balance: amt.toFixed(2),
        total_added: amt.toFixed(2),
      });
    } else {
      const currentBalance = parseFloat(wallet.total_balance || 0);
      const currentAdded = parseFloat(wallet.total_added || 0);

      wallet.total_balance = (currentBalance + amt).toFixed(2);
      wallet.total_added = (currentAdded + amt).toFixed(2);
      await wallet.save();
    }

    await WalletTransaction.create({
      wallet_id: wallet.id,
      vendor_id,
      transaction_id,
      type: "add",
      amount: amt.toFixed(2),
      balance_after: wallet.total_balance,
      description: "Funds added to wallet",
      transaction_type,
    });

    res.json({ success: true, wallet });
  } catch (err) {
    console.error("Error in addMoney:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getTransactions = async (req, res) => {
  try {
    const { vendor_id } = req.params;
    console.log("vendor_id type:", typeof vendor_id, "value:", vendor_id);
    const txns = await WalletTransaction.findAll({
      where: { vendor_id },
      order: [["created_at", "DESC"]],
    });
    res.json({ success: true, txns });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.addFromVendor = async (req, res) => {
  const t = await CampaignWallet.sequelize.transaction();

  try {
    const { vendor_id, amount, source, transaction_type } = req.body;
    const amt = parseFloat(amount);

    if (isNaN(amt) || amt <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid amount." });
    }

    // ✅ Step 1: Find vendor wallet
    const vendorWallet = await VendorWallet.findOne({ where: { vendor_id } });
    if (!vendorWallet) {
      return res
        .status(404)
        .json({ success: false, message: "Vendor wallet not found." });
    }

    if (parseFloat(vendorWallet.withdrawable_balance) < amt) {
      return res.status(400).json({
        success: false,
        message: "Insufficient balance in vendor wallet.",
      });
    }

    // ✅ Step 2: Deduct from vendor wallet
    vendorWallet.withdrawable_balance = (
      parseFloat(vendorWallet.withdrawable_balance) - amt
    ).toFixed(2);
    // vendorWallet.total_spent = (
    //   parseFloat(vendorWallet.total_spent || 0) + amt
    // ).toFixed(2);
    await vendorWallet.save({ transaction: t });

    // ✅ Step 3: Add to campaign wallet
    let campaignWallet = await CampaignWallet.findOne({ where: { vendor_id } });
    if (!campaignWallet) {
      campaignWallet = await CampaignWallet.create(
        {
          vendor_id,
          total_balance: amt.toFixed(2),
          total_added: amt.toFixed(2),
          withdrawable_balance: amt.toFixed(2),
        },
        { transaction: t }
      );
    } else {
      const currentBalance = parseFloat(campaignWallet.total_balance || 0);
      const currentAdded = parseFloat(campaignWallet.total_added || 0);
      campaignWallet.total_balance = (currentBalance + amt).toFixed(2);
      campaignWallet.total_added = (currentAdded + amt).toFixed(2);
      //   campaignWallet.withdrawable_balance = (
      //     parseFloat(campaignWallet.withdrawable_balance || 0) + amt
      //   ).toFixed(2);
      await campaignWallet.save({ transaction: t });
    }

    // ✅ Step 4: Record transactions
    await WalletTransaction.create(
      {
        wallet_id: campaignWallet.id,
        vendor_id,
        transaction_type,
        source,
        amount: amt.toFixed(2),
        description: "Funds transferred from vendor wallet",
        transaction_id: null,
        status: "completed",
      },
      { transaction: t }
    );

    // ✅ Step 5: Commit transaction
    await t.commit();

    res.json({
      success: true,
      message: "Funds transferred successfully.",
      campaignWallet,
      vendorWallet,
    });
  } catch (err) {
    await t.rollback();
    console.error("Error in addFromVendor:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
