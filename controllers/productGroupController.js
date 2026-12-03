const ProductGroup = require("../models/ProductGroup");
const ProductGroupItem = require("../models/ProductGroupItems");
const Product = require("../models/Product");
const Store = require("../models/Store");
exports.getGroups = async (req, res) => {
  try {
    const groups = await ProductGroup.findAll({
      include: [
        {
          model: Product,
          as: "products",
          attributes: ["id", "name"],
          through: { attributes: [] },
        },
      ],
    });
    res.json({ success: true, data: groups });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createGroup = async (req, res) => {
  try {
    const { name, productIds = [] } = req.body;

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    // ✅ get store from logged-in user
    const store = await Store.findOne({
      where: { owner_id: req.user.id }, // seller id
      attributes: ["id"],
    });

    if (!store) {
      return res.status(400).json({
        success: false,
        message: "Store not found for this user",
      });
    }

    const group = await ProductGroup.create({
      name,
      store_id: store.id, // ✅ NEVER NULL now
    });

    if (productIds.length > 0) {
      const rows = productIds.map((pid) => ({
        group_id: group.id,
        product_id: pid,
      }));
      await ProductGroupItem.bulkCreate(rows);
    }

    return res.json({
      success: true,
      message: "Product group created successfully",
      data: group,
    });
  } catch (err) {
    console.error("Create group error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.addProductsToExistingGroup = async (req, res) => {
  try {
    const { group_id, productIds } = req.body;

    const rows = productIds.map((pid) => ({
      group_id,
      product_id: pid,
    }));

    await ProductGroupItem.bulkCreate(rows, { ignoreDuplicates: true });

    res.json({ success: true, message: "Products added to group" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
