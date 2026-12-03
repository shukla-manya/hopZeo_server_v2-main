// controllers/categoryController.js
const Category = require("../models/Category");
const SubCategory = require("../models/SubCategory");
const SubcategoryChild = require("../models/SubcategoryChild");
const { Op } = require("sequelize");
const path = require("path");
const fs = require("fs").promises;
const config = require("../config/app");
const liveServerSync = require("../services/liveServerSync");

// Generate clean URL slug
const generateSlug = (name) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim("-");
};

// Handle image upload (logo/banner)
const handleFileUpload = async (file) => {
  if (!file) throw new Error("No file provided");

  try {
    const uploadDir = "uploads/categories";
    const fullUploadDir = path.join(__dirname, "..", uploadDir);
    await fs.mkdir(fullUploadDir, { recursive: true });

    const timestamp = Date.now();
    const ext = path.extname(file.originalname) || ".jpg";
    const filename = `category-${timestamp}-${Math.round(Math.random() * 1e9)}${ext}`;
    const filepath = path.join(fullUploadDir, filename);

    await fs.writeFile(filepath, file.buffer);
    return `/uploads/categories/${filename}`;
  } catch (error) {
    console.error("Image upload failed:", error);
    throw new Error(`Upload failed: ${error.message}`);
  }
};

// ==================== GET ALL CATEGORIES WITH SUB & LEVEL-3 ====================
exports.getCategories = async (req, res) => {
  try {
    const { page = 1, limit = 30, search = "", level = "", parent_id = "" } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {};
    if (search) whereClause[Op.or] = [{ name: { [Op.like]: `%${search}%` } }];
    if (level && level !== "") whereClause.level = level;
    if (parent_id !== "") whereClause.parent_id = parent_id === "null" ? null : parent_id;

    const { count, rows: categories } = await Category.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [["sort_order", "ASC"], ["createdAt", "DESC"]],
      include: [
        {
          model: SubCategory,
          as: "subCategories",
          where: { is_active: true },
          required: false,
          attributes: ["id", "name", "slug", "priority", "is_active", "meta_title", "meta_description", "meta_keywords"],
          include: [
            {
              model: SubcategoryChild,
              as: "subCategoryChildren",
              attributes: ["id", "subcategories_name", "subcategories_slug", "is_active"],
              required: false,
            },
          ],
        },
      ],
    });

    const formattedCategories = categories.map((category) => {
      const cat = category.toJSON();

      if (cat.image && !cat.image.startsWith("http")) {
        cat.image = config.getImageUrl(cat.image);
      }

      cat.subcategories = (cat.subCategories || []).map((sub) => ({
        id: sub.id,
        name: sub.name,
        slug: sub.slug,
        priority: sub.priority,
        is_active: sub.is_active,
        meta_title: sub.meta_title,
        meta_description: sub.meta_description,
        meta_keywords: sub.meta_keywords,
        sub_sub_categories: (sub.subCategoryChildren || []).map((child) => ({
          id: child.id,
          name: child.subcategories_name,
          slug: child.subcategories_slug,
          is_active: child.is_active ?? true,
        })),
      }));

      delete cat.subCategories;
      return cat;
    });

    const allCategories = await Category.findAll({
      where: { is_active: true },
      attributes: ["id", "name", "level"],
      order: [["name", "ASC"]],
    });

    res.json({
      success: true,
      data: {
        categories: formattedCategories,
        allCategories,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: parseInt(limit),
        },
      },
    });
  } catch (error) {
    console.error("Get categories error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch categories", error: error.message });
  }
};

// ==================== GET SINGLE CATEGORY ====================
exports.getCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await Category.findByPk(id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });

    const data = category.toJSON();
    if (data.image && !data.image.startsWith("http")) {
      data.image = config.getImageUrl(data.image);
    }

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ==================== CREATE CATEGORY ====================
exports.createCategory = async (req, res) => {
  try {
    const { name, description, priority = 0, isActive = true, parent_id = null, metaTitle, metaDescription, metaKeywords } = req.body;

    if (!name) return res.status(400).json({ success: false, message: "Category name is required" });

    const slug = generateSlug(name);
    const existing = await Category.findOne({ where: { slug } });
    if (existing) {
      return res.status(400).json({ success: false, message: "Category with this name already exists" });
    }

    let level = 1;
    if (parent_id) {
      const parent = await Category.findByPk(parent_id);
      if (parent) level = parent.level + 1;
      if (level > 3) return res.status(400).json({ success: false, message: "Maximum category level is 3" });
    }

    let image = null;
    if (req.files?.logo?.[0]) image = await handleFileUpload(req.files.logo[0]);

    const category = await Category.create({
      name,
      slug,
      description: description || null,
      image,
      parent_id: parent_id ? parseInt(parent_id) : null,
      level,
      sort_order: parseInt(priority),
      is_active: Boolean(isActive),
      meta_title: metaTitle || null,
      meta_description: metaDescription || null,
      meta_keywords: metaKeywords || null,
    });

    if (process.env.SYNC_TO_LIVE === "true") {
      try { await liveServerSync.syncCategory(category.toJSON()); } catch (e) {}
    }

    res.status(201).json({ success: true, message: "Category created", data: category });
  } catch (error) {
    console.error("Create category error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==================== UPDATE CATEGORY ====================
exports.updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const category = await Category.findByPk(id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });

    if (updates.name && updates.name !== category.name) {
      const newSlug = generateSlug(updates.name);
      const exists = await Category.findOne({ where: { slug: newSlug, id: { [Op.ne]: id } } });
      if (exists) return res.status(400).json({ success: false, message: "Name already exists" });
      updates.slug = newSlug;
    }

    if (req.files?.logo?.[0]) {
      if (category.image) {
        try { await fs.unlink(path.join(__dirname, "..", "..", category.image)); } catch (e) {}
      }
      updates.image = await handleFileUpload(req.files.logo[0]);
    }

    if (updates.parent_id !== undefined) {
      const parent = updates.parent_id ? await Category.findByPk(updates.parent_id) : null;
      updates.level = parent ? parent.level + 1 : 1;
      if (updates.level > 3) return res.status(400).json({ success: false, message: "Max level 3" });
    }

    await category.update(updates);

    if (process.env.SYNC_TO_LIVE === "true") {
      try { await liveServerSync.updateOnLive("categories", id, category.toJSON()); } catch (e) {}
    }

    res.json({ success: true, message: "Updated", data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==================== DELETE CATEGORY ====================
exports.deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const category = await Category.findByPk(id);
    if (!category) return res.status(404).json({ success: false, message: "Not found" });

    const hasChildren = await Category.count({ where: { parent_id: id } });
    if (hasChildren > 0) return res.status(400).json({ success: false, message: "Cannot delete: has subcategories" });

    if (category.image) {
      try { await fs.unlink(path.join(__dirname, "..", "..", category.image)); } catch (e) {}
    }

    await category.destroy();

    if (process.env.SYNC_TO_LIVE === "true") {
      try { await liveServerSync.deleteFromLive("categories", id); } catch (e) {}
    }

    res.json({ success: true, message: "Deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==================== TOGGLE VISIBILITY ====================
exports.toggleCategoryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const cat = await Category.findByPk(id);
    if (!cat) return res.status(404).json({ success: false, message: "Not found" });
    await cat.update({ is_active: !cat.is_active });
    res.json({ success: true, data: { id, is_active: cat.is_active } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.toggleSubCategoryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const sub = await SubCategory.findByPk(id);
    if (!sub) return res.status(404).json({ success: false, message: "Not found" });
    await sub.update({ is_active: !sub.is_active });
    res.json({ success: true, data: { id, is_active: sub.is_active } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.toggleSubcategoryChildStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const child = await SubcategoryChild.findByPk(id);
    if (!child) return res.status(404).json({ success: false, message: "Not found" });
    const field = child.is_active !== undefined ? "is_active" : "status";
    const newStatus = !child[field];
    await child.update({ [field]: newStatus });
    res.json({ success: true, data: { id, is_active: newStatus } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==================== NEW: HIDE / SHOW ENTIRE TREE ====================
exports.hideCategoryTree = async (req, res) => {
  try {
    const { id } = req.params;
    await Category.update({ is_active: false }, { where: { id } });

    const subCats = await SubCategory.findAll({ where: { category_id: id }, attributes: ["id"] });
    const ids = subCats.map(s => s.id);
    if (ids.length > 0) {
      await SubCategory.update({ is_active: false }, { where: { id: ids } });
      await SubcategoryChild.update({ is_active: false }, { where: { sub_category_id: ids } });
    }

    res.json({ success: true, message: "Entire tree hidden" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.showCategoryTree = async (req, res) => {
  try {
    const { id } = req.params;
    await Category.update({ is_active: true }, { where: { id } });

    const subCats = await SubCategory.findAll({ where: { category_id: id }, attributes: ["id"] });
    const ids = subCats.map(s => s.id);
    if (ids.length > 0) {
      await SubCategory.update({ is_active: true }, { where: { id: ids } });
      await SubcategoryChild.update({ is_active: true }, { where: { sub_category_id: ids } });
    }

    res.json({ success: true, message: "Entire tree shown" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.hideAllChildrenOfSubCategory = async (req, res) => {
  try {
    const { subCategoryId } = req.params;
    await SubcategoryChild.update(
      { is_active: false },
      { where: { sub_category_id: subCategoryId } }
    );
    res.json({ success: true, message: "All level-3 hidden" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==================== EXPORT CATEGORIES ====================
exports.exportCategories = async (req, res) => {
  try {
    const categories = await Category.findAll({
      order: [["sort_order", "ASC"]],
      include: [{ model: Category, as: "parent", attributes: ["name"] }],
    });

    const data = categories.map(c => ({
      ID: c.id,
      Name: c.name,
      Slug: c.slug,
      Priority: c.sort_order,
      Status: c.is_active ? "Active" : "Inactive",
      Level: c.level,
      Parent: c.parent?.name || "None",
      Created: c.createdAt.toISOString().split("T")[0],
    }));

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: "Export failed" });
  }
};
module.exports = exports;