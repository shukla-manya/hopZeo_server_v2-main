const CourierCompany = require("../models/courierCompany");
const Zone = require("../models/CourierZones");
const { Op } = require("sequelize");
const { sequelize } = require("../config/database"); // for transaction
const buildPagination = require("../utils/pagination");
const CourierRate = require("../models/courierRates");

/* ---------------- COURIER COMPANIES ---------------- */

exports.listCompanies = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;

    const where = search ? { name: { [Op.like]: `%${search}%` } } : {};

    const total = await CourierCompany.count({ where });

    const data = await CourierCompany.findAll({
      where,
      order: [["name", "ASC"]],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
    });

    res.json({
      success: true,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createCompany = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name?.trim())
      return res.status(400).json({ success: false, message: "Name required" });

    const exists = await CourierCompany.findOne({
      where: { name: { [Op.like]: name } },
    });
    if (exists)
      return res
        .status(400)
        .json({ success: false, message: "Already exists" });

    const company = await CourierCompany.create({ name: name.trim() });
    res.json({ success: true, data: company });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCompany = async (req, res) => {
  try {
    const { name } = req.body;

    const c = await CourierCompany.findByPk(req.params.id);
    if (!c)
      return res.status(404).json({ success: false, message: "Not found" });

    await c.update({ name });
    res.json({ success: true, data: c });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteCompany = async (req, res) => {
  try {
    await CourierCompany.destroy({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ---------------- ZONES ---------------- */

exports.listZones = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;

    const where = search ? { name: { [Op.like]: `%${search}%` } } : {};

    const total = await Zone.count({ where });

    const data = await Zone.findAll({
      where,
      order: [["name", "ASC"]],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
    });

    res.json({
      success: true,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createZone = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name?.trim())
      return res
        .status(400)
        .json({ success: false, message: "Zone name required" });

    const exists = await Zone.findOne({
      where: { name: { [Op.like]: name } },
    });
    if (exists)
      return res
        .status(400)
        .json({ success: false, message: "Already exists" });

    const zone = await Zone.create({ name: name.trim() });

    res.json({ success: true, data: zone });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateZone = async (req, res) => {
  try {
    const { name } = req.body;

    const z = await Zone.findByPk(req.params.id);
    if (!z)
      return res
        .status(404)
        .json({ success: false, message: "Zone not found" });

    await z.update({ name });

    res.json({ success: true, data: z });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteZone = async (req, res) => {
  try {
    await Zone.destroy({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ---------------- RATES (GROUPED) ---------------- */

// GET /api/admin/courier/rates?search_courier=&search_zone=&page=1&limit=10
exports.listRates = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search_courier = "",
      search_zone = "",
    } = req.query;

    const where = {};
    const companyWhere = {};
    const zoneWhere = {};

    if (search_courier.trim()) {
      companyWhere.name = { [Op.like]: `%${search_courier}%` };
    }

    if (search_zone.trim()) {
      zoneWhere.name = { [Op.like]: `%${search_zone}%` };
    }

    const rows = await CourierRate.findAll({
      where,
      include: [
        {
          model: CourierCompany,
          as: "company",
          attributes: ["id", "name"],
          where: companyWhere,
        },
        {
          model: Zone,
          as: "zone",
          attributes: ["id", "name"],
          where: zoneWhere,
        },
      ],
      order: [["id", "ASC"]],
    });

    // GROUP BY (courier_company_id, mode, weight_category)
    const grouped = {};

    rows.forEach((r) => {
      const key = `${r.courier_company_id}-${r.mode}-${r.weight_category}`;

      if (!grouped[key]) {
        grouped[key] = {
          courier_company_id: r.courier_company_id,
          courier_name: r.company?.name,
          mode: r.mode,
          weight_category: r.weight_category,
          zones: [],
        };
      }

      grouped[key].zones.push({
        id: r.id,
        zone_id: r.zone_id,
        zone_name: r.zone?.name,
        courier_price: r.courier_price,
        seller_price: r.seller_price,
      });
    });

    const allGroups = Object.values(grouped);
    const totalItems = allGroups.length;
    const pageInt = parseInt(page);
    const limitInt = parseInt(limit);
    const start = (pageInt - 1) * limitInt;
    const end = start + limitInt;

    const paginatedGroups = allGroups.slice(start, end);

    res.json({
      success: true,
      data: paginatedGroups,
      pagination: buildPagination(pageInt, limitInt, totalItems),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/admin/courier/rates
// Payload:
// {
//   courier_company_id: 2,
//   mode: "Normal",
//   weight_category: "1kg",
//   zone_prices: [
//     { zone_id: 1, courier_price: 50, seller_price: 60 },
//     { zone_id: 2, courier_price: 60, seller_price: 70 }
//   ]
// }
exports.createRate = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { courier_company_id, mode, weight_category, zone_prices } = req.body;

    if (!courier_company_id || !mode || !weight_category || !zone_prices)
      return res.status(400).json({
        success: false,
        message: "Required fields missing",
      });

    if (!Array.isArray(zone_prices) || zone_prices.length === 0) {
      return res.status(400).json({
        success: false,
        message: "zone_prices must be a non-empty array",
      });
    }

    // A — Delete old rows and recreate fresh
    await CourierRate.destroy({
      where: { courier_company_id, mode, weight_category },
      transaction: t,
    });

    const rowsToCreate = zone_prices
      .filter((z) => z.zone_id)
      .map((z) => ({
        courier_company_id,
        mode,
        weight_category,
        zone_id: z.zone_id,
        courier_price: z.courier_price || 0,
        seller_price: z.seller_price || 0,
      }));

    const createdRows = await CourierRate.bulkCreate(rowsToCreate, {
      transaction: t,
    });

    await t.commit();
    return res.json({ success: true, data: createdRows });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// For grouped strategy we can just reuse createRate logic for PUT also
// PUT /api/admin/courier/rates
exports.updateRate = async (req, res) => {
  // Same as createRate: group is identified by courier_company_id, mode, weight_category
  return exports.createRate(req, res);
};

exports.deleteRate = async (req, res) => {
  try {
    await CourierRate.destroy({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ---------------- SELLER SIDE (FORWARD RATES) ---------------- */

exports.listCouriers = async (req, res) => {
  try {
    const companies = await CourierCompany.findAll({
      order: [["name", "ASC"]],
      attributes: ["id", "name"],
    });

    return res.json({ success: true, couriers: companies });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/shipping/courier_rates?courier_id=
exports.getRates = async (req, res) => {
  try {
    const { courier_id } = req.query;

    if (!courier_id)
      return res.json({ success: false, message: "courier_id required" });

    const zones = await Zone.findAll({ attributes: ["id", "name"] });
    const weights = ["500gms", "1kg", "2kg", "3kg", "4kg", "5kg", ">5kg"];

    const output = [];

    for (let w of weights) {
      const row = { label: w, rates: [] };

      for (let z of zones) {
        const rate = await CourierRate.findOne({
          where: {
            courier_company_id: courier_id,
            weight_category: w,
            zone_id: z.id,
          },
        });

        row.rates.push({
          courier_price: rate?.courier_price || 0,
          seller_price: rate?.seller_price || 0,
        });
      }

      output.push(row);
    }

    res.json({
      success: true,
      zones: zones.map((z) => z.name),
      weights: output,
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
};
