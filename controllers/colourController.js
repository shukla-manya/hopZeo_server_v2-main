const { Colour } = require("../models");
const { Op } = require("sequelize");

// GET all colours (with pagination + search)
exports.getColours = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    const whereCondition = search ? { name: { [Op.like]: `%${search}%` } } : {};

    const { count, rows } = await Colour.findAndCountAll({
      where: whereCondition,
      limit,
      offset,
      order: [["createdAt", "DESC"]],
    });

    res.json({
      success: true,
      data: {
        colors: rows,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          limit,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET single color
exports.getColorById = async (req, res) => {
  try {
    const color = await Colour.findByPk(req.params.id);
    if (!color)
      return res
        .status(404)
        .json({ success: false, message: "Colour not found" });
    res.json({ success: true, data: color });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// CREATE color
exports.createColor = async (req, res) => {
  try {
    const { name, code, description, is_active } = req.body;
    const color = await Colour.create({ name, code, description, is_active });
    res.status(201).json({ success: true, data: color });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// UPDATE color
exports.updateColor = async (req, res) => {
  try {
    const color = await Colour.findByPk(req.params.id);
    if (!color)
      return res
        .status(404)
        .json({ success: false, message: "Colour not found" });
    await color.update(req.body);
    res.json({ success: true, data: color });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE color
exports.deleteColor = async (req, res) => {
  try {
    const color = await Colour.findByPk(req.params.id);
    if (!color)
      return res
        .status(404)
        .json({ success: false, message: "Colour not found" });
    await color.destroy();
    res.json({ success: true, message: "Colour deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// TOGGLE active/inactive
exports.toggleColorStatus = async (req, res) => {
  try {
    const color = await Colour.findByPk(req.params.id);
    if (!color)
      return res
        .status(404)
        .json({ success: false, message: "Colour not found" });
    color.is_active = !color.is_active;
    await color.save();
    res.json({ success: true, data: color });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
