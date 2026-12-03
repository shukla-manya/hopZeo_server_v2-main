// controllers/warehouseController.js
const { Op } = require("sequelize");
const Warehouse = require("../models/Warehouse");

const PARCELHUB_URL = "https://parcelhub.co.in/index.php";
const PARCELHUB_API_KEY = process.env.PARCELHUB_API_KEY;
// ✅ Fetch warehouses from ParcelHub (proxy endpoint)
exports.getPendingFromParcelHub = async (req, res) => {
  console.log("getPendingFromParcelHub called", req.body);
  try {
    const { customer_email } = req.body; // ✅ fixed

    if (!customer_email) {
      return res.status(400).json({
        success: false,
        message: "customer_email is required",
      });
    }

    const query = new URLSearchParams({
      route: "webServices/index",
      action: "get_warehouses",
      version: "1",
    }).toString();

    const response = await fetch(`https://parcelhub.co.in/index.php?${query}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": PARCELHUB_API_KEY,
      },
      body: JSON.stringify({ customer_email }),
    });

    const data = await response.json();
    return res.json({ success: true, data });
  } catch (err) {
    console.error("ParcelHub fetch error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch ParcelHub warehouses",
    });
  }
};

// ✅ Accept warehouse
exports.acceptWarehouse = async (req, res) => {
  try {
    const warehouse = req.body.warehouse;

    if (!warehouse || !warehouse.warehouse_id) {
      return res
        .status(400)
        .json({ success: false, message: "warehouse object required" });
    }

    const existing = await Warehouse.findOne({
      where: { warehouse_id: warehouse.warehouse_id },
    });

    const data = {
      warehouse_id: warehouse.warehouse_id,
      name: warehouse.name || warehouse.warehouse_name || "Unnamed Warehouse",
      address_line1:
        warehouse.address || warehouse.address_line1 || "Unknown Address",
      city: warehouse.city || null,
      state: warehouse.state || null,
      country: warehouse.country || "India",
      pincode: warehouse.pincode || null,
      contact_number: warehouse.contact_number || null,
      contact_person: warehouse.contact_person || "N/A",
      email: warehouse.email || null, // ✅ added email
      type: "pickup",
      status: "active",
    };

    if (existing) {
      await existing.update(data);
    } else {
      await Warehouse.create(data);
    }

    return res.status(200).json({
      success: true,
      message: existing ? "Warehouse reactivated" : "Warehouse accepted",
    });
  } catch (err) {
    console.error("acceptWarehouse error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Reject warehouse
exports.rejectWarehouse = async (req, res) => {
  console.log("rejectWarehouse called", req.body);
  try {
    const warehouse = req.body.warehouse;

    if (!warehouse || !warehouse.warehouse_id) {
      return res
        .status(400)
        .json({ success: false, message: "warehouse object required" });
    }

    const existing = await Warehouse.findOne({
      where: { warehouse_id: warehouse.warehouse_id },
    });

    const data = {
      warehouse_id: warehouse.warehouse_id,
      name: warehouse.name || warehouse.warehouse_name || "Unnamed Warehouse",
      address_line1:
        warehouse.address || warehouse.address_line1 || "Unknown Address",
      city: warehouse.city || null,
      state: warehouse.state || null,
      country: warehouse.country || "India",
      pincode: warehouse.pincode || null,
      contact_number: warehouse.phone || warehouse.contact_number || null,
      contact_person: warehouse.contact_person || "N/A",
      email: warehouse.email || null,
      type: "pickup",
      status: "inactive",
    };

    if (existing) {
      await existing.update(data);
    } else {
      await Warehouse.create(data);
    }

    return res.status(200).json({
      success: true,
      message: existing ? "Warehouse deactivated" : "Warehouse rejected",
    });
  } catch (err) {
    console.error("rejectWarehouse error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Get stored warehouses
exports.getWarehouses = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    const where = search
      ? {
          [Op.or]: [
            { name: { [Op.like]: `%${search}%` } },
            // { warehouse_name: { [Op.like]: `%${search}%` } },
            { city: { [Op.like]: `%${search}%` } },
            { pincode: { [Op.like]: `%${search}%` } },
          ],
        }
      : {};

    const { count, rows } = await Warehouse.findAndCountAll({
      where,
      limit,
      offset,
      order: [["created_at", "DESC"]], // ✅ fixed
    });

    return res.json({
      success: true,
      data: {
        warehouses: rows,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          limit,
        },
      },
    });
  } catch (err) {
    console.error("getWarehouses error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
