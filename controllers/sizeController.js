// const db = require("../models"); // assuming Sequelize or similar ORM
const { Size } = require("../models");
const { Op } = require("sequelize");

// GET all sizes (with pagination)
// GET all sizes (with pagination + search)
exports.getSizes = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || "";

    const offset = (page - 1) * limit;

    const whereCondition = search
      ? { name: { [Op.like]: `%${search}%` } } // Case-insensitive search
      : {};

    const { count, rows } = await Size.findAndCountAll({
      where: whereCondition,
      limit,
      offset,
      order: [["createdAt", "DESC"]],
    });

    res.json({
      success: true,
      data: {
        sizes: rows,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          limit,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching sizes:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET single size
exports.getSizeById = async (req, res) => {
  try {
    const size = await Size.findByPk(req.params.id);
    if (!size)
      return res
        .status(404)
        .json({ success: false, message: "Size not found" });
    res.json({ success: true, data: size });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// CREATE size
exports.createSize = async (req, res) => {
  try {
    const { name, description, is_active } = req.body;
    const size = await Size.create({ name, description, is_active });
    res.status(201).json({ success: true, data: size });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// UPDATE size
exports.updateSize = async (req, res) => {
  try {
    const size = await Size.findByPk(req.params.id);
    if (!size)
      return res
        .status(404)
        .json({ success: false, message: "Size not found" });

    await size.update(req.body);
    res.json({ success: true, data: size });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE size
exports.deleteSize = async (req, res) => {
  try {
    const size = await Size.findByPk(req.params.id);
    if (!size)
      return res
        .status(404)
        .json({ success: false, message: "Size not found" });

    await size.destroy();
    res.json({ success: true, message: "Size deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// TOGGLE is_active
exports.toggleSizeStatus = async (req, res) => {
  try {
    const size = await Size.findByPk(req.params.id);
    if (!size)
      return res
        .status(404)
        .json({ success: false, message: "Size not found" });

    size.is_active = !size.is_active;
    await size.save();
    res.json({ success: true, data: size });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
