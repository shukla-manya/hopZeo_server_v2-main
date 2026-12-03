const { VendorWallet, Store } = require("../models");

async function getOrCreateWallet(vendorId, t = null) {
  let wallet = await VendorWallet.findOne({
    where: { vendor_id: vendorId },
    transaction: t,
  });
  if (!wallet) {
    wallet = await VendorWallet.create(
      { vendor_id: vendorId },
      { transaction: t }
    );
  }
  return wallet;
}

exports.updateWalletOnOrderCreate = async (storeId, subtotal, t) => {
  const store = await Store.findByPk(storeId, { transaction: t });
  if (!store) return;

  const wallet = await getOrCreateWallet(store.owner_id, t);
  wallet.pending_amount += subtotal;
  await wallet.save({ transaction: t });
};

exports.updateWalletOnDelivery = async (order, t) => {
  const store = await Store.findByPk(order.storeId, { transaction: t });
  if (!store) return;

  const vendorId = store.owner_id;
  const wallet = await getOrCreateWallet(vendorId, t);

  const totalAmount = parseFloat(order.totalAmount || 0);
  const tax = parseFloat(order.taxAmount || 0);
  const commission = parseFloat(order.commissionAmount || 0);
  const shipping = parseFloat(order.shippingAmount || 0);
  const earnings = totalAmount - commission - tax;

  wallet.total_earned += earnings;
  wallet.withdrawable_balance += earnings;
  wallet.total_tax += tax;
  wallet.total_commission += commission;
  wallet.total_delivery_charge += shipping;
  wallet.pending_amount -= parseFloat(order.subtotal || 0);

  await wallet.save({ transaction: t });
};

exports.updateWalletOnCancel = async (storeId, subtotal, t) => {
  const store = await Store.findByPk(storeId, { transaction: t });
  if (!store) return;

  const wallet = await getOrCreateWallet(store.owner_id, t);
  if (wallet.pending_amount >= subtotal) {
    wallet.pending_amount -= subtotal;
    await wallet.save({ transaction: t });
  }
};
