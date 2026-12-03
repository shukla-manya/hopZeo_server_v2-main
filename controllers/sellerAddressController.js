// controllers/sellerAddressController.js
const SellerAddress = require("../models/sellerAddress");
const { sequelize } = require("../config/database");
const { Op } = require("sequelize");

exports.getAddressesForSeller = async (req, res) => {
  try {
    const sellerId = req.params.sellerId;
    const type = req.query.type; // optional filter
    const where = { seller_id: sellerId };
    if (type) where.type = type;

    const rows = await SellerAddress.findAll({
      where,
      order: [
        ["is_default", "DESC"],
        ["created_at", "DESC"],
      ],
    });
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createAddress = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const seller_id = req.params.sellerId;
    const payload = { ...req.body, seller_id };

    // basic validation
    if (
      !payload.nickname ||
      !payload.address_line1 ||
      !payload.contact_number
    ) {
      await t.rollback();
      return res
        .status(400)
        .json({ success: false, message: "Missing required fields" });
    }

    // if is_default true -> unset other defaults for this seller + type
    if (payload.is_default) {
      await SellerAddress.update(
        { is_default: false },
        {
          where: { seller_id, type: payload.type },
          transaction: t,
        }
      );
    }

    const created = await SellerAddress.create(payload, { transaction: t });
    await t.commit();
    return res.json({
      success: true,
      message: "SellerAddress created",
      data: created,
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateAddress = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const id = req.params.id;
    const payload = req.body;

    const address = await SellerAddress.findByPk(id);
    if (!address) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "SellerAddress not found" });
    }

    // Only seller can update their address (extra check)
    // if (address.seller_id !== req.user.seller_id) return 403 - implement as needed

    if (payload.is_default) {
      await SellerAddress.update(
        { is_default: false },
        {
          where: {
            seller_id: address.seller_id,
            type: payload.type || address.type,
          },
          transaction: t,
        }
      );
    }

    await address.update(payload, { transaction: t });
    await t.commit();
    return res.json({
      success: true,
      message: "SellerAddress updated",
      data: address,
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteAddress = async (req, res) => {
  try {
    const id = req.params.id;
    const deleted = await SellerAddress.destroy({ where: { id } });
    return res.json({ success: true, message: "Deleted", data: { deleted } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
