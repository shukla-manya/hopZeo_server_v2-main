const {
  Order,
  Product,
  Store,
  User,
  OrderItem,
  WithdrawHistory,
  VendorWallet,
} = require("../models/index.js");
const { Op } = require("sequelize");
exports.vendorWallet = async (req, res) => {
  try {
    const vendorId = req.user.id;

    // 1️⃣ Get vendor's store
    const store = await Store.findOne({ where: { owner_id: vendorId } });
    if (!store) {
      return res
        .status(404)
        .json({ success: false, message: "Store not found" });
    }

    // 2️⃣ Fetch vendor wallet directly
    const wallet = await VendorWallet.findOne({
      where: { vendor_id: vendorId },
    });

    // 3️⃣ If wallet not found, initialize with zeros
    if (!wallet) {
      return res.status(200).json({
        success: true,
        data: {
          withdrawableBalance: 0,
          pendingWithdraw: 0,
          totalTaxGiven: 0,
          totalCommissionGiven: 0,
          totalDeliveryCharge: 0,
          alreadyWithdraw: 0,
        },
      });
    }

    // 4️⃣ Fetch already withdrawn from WithdrawHistory
    const withdrawRecords = await WithdrawHistory.findAll({
      where: { vendor_id: vendorId, status: "approved" },
    });

    const alreadyWithdraw = withdrawRecords.reduce(
      (acc, record) => acc + parseFloat(record.amount || 0),
      0
    );

    // 5️⃣ Prepare and return wallet data
    return res.status(200).json({
      success: true,
      data: {
        withdrawableBalance: parseFloat(wallet.withdrawable_balance || 0),
        pendingWithdraw: parseFloat(wallet.pending_amount || 0),
        totalTaxGiven: parseFloat(wallet.total_tax || 0),
        totalCommissionGiven: parseFloat(wallet.total_commission || 0),
        totalDeliveryCharge: parseFloat(wallet.total_delivery_charge || 0),
        alreadyWithdraw,
      },
    });
  } catch (error) {
    console.error("Error fetching vendor wallet data:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

exports.deliveredOrders = async (req, res) => {
  try {
    const vendorId = req.user.id;
    const store = await Store.findOne({ where: { owner_id: vendorId } });
    if (!store) {
      return res
        .status(404)
        .json({ success: false, message: "Store not found" });
    }
    const orders = await Order.findAll({
      where: { store_id: store.id, status: "delivered" },
      include: [
        {
          model: OrderItem,
          as: "items",
          include: [{ model: Product, as: "product" }],
        },
        {
          model: User,
          as: "customer",
          attributes: ["id", "first_name", "last_name", "email"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });
    return res.status(200).json({ success: true, data: orders });
  } catch (error) {
    console.error("Error fetching delivered orders:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};
exports.pendingOrders = async (req, res) => {
  try {
    const vendorId = req.user.id;

    // Find store by vendor
    const store = await Store.findOne({ where: { owner_id: vendorId } });
    if (!store) {
      return res
        .status(404)
        .json({ success: false, message: "Store not found" });
    }

    // Fetch orders with pending status
    const orders = await Order.findAll({
      where: {
        store_id: store.id,
        status: {
          [Op.in]: ["pending", "confirmed", "packaging", "out_for_delivery"],
        },
      }, // 👈 only difference
      include: [
        {
          model: OrderItem,
          as: "items",
          include: [{ model: Product, as: "product" }],
        },
        {
          model: User,
          as: "customer",
          attributes: ["id", "first_name", "last_name", "email"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });
    console.log("Pending Orders:", orders);

    return res.status(200).json({ success: true, data: orders });
  } catch (error) {
    console.error("Error fetching pending orders:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};
