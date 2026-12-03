// controllers/adminLocationController.js
const { sequelize } = require("../models");
const buildPagination = require("../utils/pagination");
const { Op } = require("sequelize");
const State = require("../models/State");
const City = require("../models/City");
const Pincode = require("../models/Pincode");
exports.listStates = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;
    const where = search ? { name: { [Op.like]: `%${search}%` } } : {};
    const total = await State.count({ where });
    const states = await State.findAll({
      where,
      order: [["name", "ASC"]],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
    });
    res.json({
      success: true,
      data: states,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createState = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim())
      return res
        .status(400)
        .json({ success: false, message: "State name required" });
    const existing = await State.findOne({
      where: { name: { [Op.like]: name } },
    });
    if (existing)
      return res
        .status(400)
        .json({ success: false, message: "State already exists" });
    const state = await State.create({ name: name.trim() });
    res.json({ success: true, data: state });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateState = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    const state = await State.findByPk(id);
    if (!state)
      return res
        .status(404)
        .json({ success: false, message: "State not found" });
    await state.update({ name });
    res.json({ success: true, data: state });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteState = async (req, res) => {
  try {
    const { id } = req.params;
    await State.destroy({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

/* -------- Cities -------- */

exports.listCities = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", state_id } = req.query;
    const where = {};
    if (search) where.name = { [Op.like]: `%${search}%` };
    if (state_id) where.state_id = state_id;
    const total = await City.count({ where });
    const cities = await City.findAll({
      where,
      order: [["name", "ASC"]],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
      include: [{ model: State, as: "state", attributes: ["id", "name"] }],
    });
    res.json({
      success: true,
      data: cities,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createCity = async (req, res) => {
  try {
    const { name, state_id, tier } = req.body; // include tier
    if (!name || !state_id)
      return res
        .status(400)
        .json({ success: false, message: "Name and state_id required" });

    const city = await City.create({
      name: name.trim(),
      stateId: state_id,
      tier: tier || 3, // fallback to 3 if tier not provided
    });

    res.json({ success: true, data: city });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCity = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, state_id, tier } = req.body; // include tier
    const city = await City.findByPk(id);

    if (!city)
      return res
        .status(404)
        .json({ success: false, message: "City not found" });

    await city.update({
      name: name.trim(),
      stateId: state_id,
      tier: tier, // use tier from payload
    });

    res.json({ success: true, data: city });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteCity = async (req, res) => {
  try {
    const { id } = req.params;
    await City.destroy({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

/* -------- Pincodes -------- */

exports.listPincodes = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", state_id, city_id } = req.query;
    const where = {};
    if (search) where.code = { [Op.like]: `%${search}%` };
    if (state_id) where.state_id = state_id;
    if (city_id) where.city_id = city_id;
    const total = await Pincode.count({ where });
    const pincodes = await Pincode.findAll({
      where,
      order: [["code", "ASC"]],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
      include: [
        {
          model: State,
          as: "state",
          attributes: ["id", "name"],
        },
        {
          model: City,
          as: "city",
          // Include tier and any other columns you want from City
          attributes: [
            "id",
            "name",
            "tier",
            "state_id",
            "createdAt",
            "updatedAt",
          ],
          include: [
            {
              model: State,
              as: "state",
              attributes: ["id", "name"], // optional nested state for city
            },
          ],
        },
      ],
    });
    res.json({
      success: true,
      data: pincodes,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createPincode = async (req, res) => {
  try {
    const { code, state_id, city_id } = req.body;

    if (!code || !state_id || !city_id)
      return res.status(400).json({
        success: false,
        message: "Code, state_id and city_id are required",
      });

    const p = await Pincode.create({
      code: code.trim(),
      stateId: state_id,
      cityId: city_id,
    });

    res.json({ success: true, data: p });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updatePincode = async (req, res) => {
  try {
    const { id } = req.params;
    const { code, state_id, city_id } = req.body;
    const p = await Pincode.findByPk(id);
    if (!p)
      return res
        .status(404)
        .json({ success: false, message: "Pincode not found" });
    await p.update({ code, state_id, city_id: city_id || null });
    res.json({ success: true, data: p });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deletePincode = async (req, res) => {
  try {
    const { id } = req.params;
    await Pincode.destroy({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};
