const Banner = require("../models/Banner");
const Seller = require("../models/User");
const Store = require("../models/Store");
const { Op, Sequelize } = require("sequelize");
require("sequelize");
const multer = require("multer");
const path = require("path");
const fs = require("fs").promises;
const config = require("../config/app");
const User = require("../models/User");

// Ensure the uploads directory exists
const UPLOADS_DIR = "uploads/banners";
fs.mkdir(UPLOADS_DIR, { recursive: true }).catch(console.error);

// Configure multer for banner image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "banner-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed."
      ),
      false
    );
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Helper function to delete an image file
const deleteImageFile = async (filename) => {
  if (!filename) return;
  try {
    const imagePath = path.join(__dirname, "..", UPLOADS_DIR, filename);
    await fs.unlink(imagePath);
  } catch (error) {
    // Log error if file deletion fails but don't crash the app
    console.error(`Error deleting banner image ${filename}:`, error);
  }
};

// --- REWRITTEN AND SIMPLIFIED FUNCTIONS ---

// Create a new banner
const createBanner = async (req, res) => {
  try {
    // 1. Check if an image was uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Banner image is required",
      });
    }

    const {
      title,
      subtitle,
      description,
      banner_type,
      resource_type,
      resource_id,
      button_text,
      button_url,
      is_active,
      is_featured,
      seller_id,
      store_id,
    } = req.body;

    // 2. Validate required fields
    if (!banner_type) {
      await deleteImageFile(req.file.filename);
      return res.status(400).json({
        success: false,
        message: "Banner_type are required",
      });
    }

    // 3. Create the banner
    const banner = await Banner.create({
      title,
      subtitle: subtitle || null,
      description: description || null,
      banner_type,
      resource_type: resource_type || null,
      resource_id: resource_id || null,
      button_text: button_text || null,
      button_url: button_url || null,
      is_active: is_active !== undefined ? Boolean(is_active) : true,
      is_featured: is_featured !== undefined ? Boolean(is_featured) : false,
      seller_id: seller_id || null,
      store_id: store_id || null,
      image: req.file.filename,
    });

    return res.status(201).json({
      success: true,
      message: "Banner created successfully",
      data: banner,
    });
  } catch (error) {
    if (req.file) {
      await deleteImageFile(req.file.filename);
    }
    console.error("Create banner error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create banner",
      error: error.message,
    });
  }
};

// Update banner
const updateBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const banner = await Banner.findByPk(id);

    if (!banner) {
      if (req.file) {
        await deleteImageFile(req.file.filename);
      }
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    const oldImage = banner.image;
    const {
      title,
      subtitle,
      description,
      banner_type,
      resource_type,
      resource_id,
      button_text,
      button_url,
      is_active,
      is_featured,
      seller_id,
      store_id,
    } = req.body;

    const updateData = {
      title: title || banner.title,
      subtitle: subtitle || banner.subtitle,
      description: description || banner.description,
      banner_type: banner_type || banner.banner_type,
      resource_type: resource_type || banner.resource_type,
      resource_id: resource_id || banner.resource_id,
      button_text: button_text || banner.button_text,
      button_url: button_url || banner.button_url,
      is_active:
        is_active !== undefined ? Boolean(is_active) : banner.is_active,
      is_featured:
        is_featured !== undefined ? Boolean(is_featured) : banner.is_featured,
      seller_id: seller_id || banner.seller_id,
      store_id: store_id || banner.store_id,
    };

    //  If new image uploaded
    if (req.file) {
      updateData.image = req.file.filename;
      if (oldImage) {
        await deleteImageFile(oldImage);
      }
    }

    await banner.update(updateData);

    return res.json({
      success: true,
      message: "Banner updated successfully",
      data: banner,
    });
  } catch (error) {
    if (req.file) {
      await deleteImageFile(req.file.filename);
    }
    console.error("Update banner error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update banner",
      error: error.message,
    });
  }
};

// Delete banner
const deleteBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const banner = await Banner.findByPk(id);

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    // Delete the associated image file first
    await deleteImageFile(banner.image);

    // Then destroy the database record
    await banner.destroy();

    res.json({
      success: true,
      message: "Banner deleted successfully",
    });
  } catch (error) {
    console.error("Delete banner error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete banner",
      error: error.message,
    });
  }
};

// --- Other functions (getBanners, getBannerById, etc.) remain the same ---
// --- I'm including them here for completeness ---

// Get all banners with pagination
const getBanners = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      banner_type,
      is_active,
      approval_status,
      search,
    } = req.query;

    const whereClause = {};

    if (banner_type) whereClause.banner_type = banner_type;
    if (is_active !== undefined) whereClause.is_active = is_active === "true";
    if (approval_status) whereClause.approval_status = approval_status;
    if (search)
      whereClause.title = {
        [Op.like]: `%${search}%`,
      };

    // Fetch paginated banners
    const { count, rows: banners } = await Banner.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: "seller",
          attributes: ["id", "first_name", "last_name", "email", "phone"],
        },
        {
          model: Store,
          as: "store",
          attributes: ["id", "name", "slug"],
        },
      ],
      order: [
        ["sort_order", "ASC"],
        ["created_at", "DESC"],
      ],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
    });

    const totalPages = Math.ceil(count / parseInt(limit));

    // Transform banners for frontend
    const transformedBanners = banners.map((banner) => {
      const json = banner.toJSON();
      return {
        ...json,
        image: json.image
          ? config.getImageUrl(`${UPLOADS_DIR}/${json.image}`)
          : null,
        seller_name: json.seller
          ? `${json.seller.first_name} ${json.seller.last_name}`
          : "N/A",
        store_name: json.store ? json.store.name : "N/A",
      };
    });

    // ✅ Summary stats for frontend
    const summary = await Banner.findAll({
      attributes: [
        [Sequelize.fn("COUNT", Sequelize.col("id")), "totalBanners"],
        [
          Sequelize.fn("SUM", Sequelize.literal("is_featured = true")),
          "totalFeatured",
        ],
        [Sequelize.fn("SUM", Sequelize.col("clicks")), "totalClicks"],
        [Sequelize.fn("SUM", Sequelize.col("impressions")), "totalImpressions"],
      ],
      where: whereClause,
      raw: true,
    });

    res.json({
      success: true,
      data: {
        banners: transformedBanners,
        summary: summary[0], // totalFeatured, totalClicks, totalImpressions
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: count,
          itemsPerPage: parseInt(limit),
        },
      },
    });
  } catch (error) {
    console.error("Get banners error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch banners",
      error: error.message,
    });
  }
};

const getBannersByStoreAndSeller = async (req, res) => {
  try {
    const {
      page,
      limit = 10,
      banner_type,
      is_active,
      store_id,
      seller_id,
    } = req.query;

    const whereClause = {};

    if (banner_type) {
      whereClause.banner_type = banner_type;
    }

    if (is_active !== undefined) {
      whereClause.is_active = is_active === "true";
    }

    if (store_id) {
      whereClause.store_id = store_id;
    }

    if (seller_id) {
      whereClause.seller_id = seller_id;
    }

    const { count, rows: banners } = await Banner.findAndCountAll({
      where: whereClause,
      order: [
        ["sort_order", "ASC"],
        ["created_at", "DESC"],
      ],
      limit: parseInt(limit),
      offset: parseInt(limit) * (parseInt(page) - 1),
    });

    const totalPages = Math.ceil(count / parseInt(limit));

    const transformedBanners = banners.map((banner) => ({
      ...banner.toJSON(),
      image: banner.image
        ? config.getImageUrl(`${UPLOADS_DIR}/${banner.image}`)
        : null,
    }));

    res.json({
      success: true,
      data: {
        banners: transformedBanners,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: count,
          itemsPerPage: parseInt(limit),
        },
      },
    });
  } catch (error) {
    console.error("Get banners by store/seller error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch banners by store/seller",
      error: error.message,
    });
  }
};
const updateApprovalStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // "approved" or "denied"

    if (!["approved", "denied"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status. Must be 'approved' or 'denied'.",
      });
    }

    const banner = await Banner.findByPk(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }
    console.log("banner:", banner);
    await banner.update({ approval_status: status });

    res.json({
      success: true,
      message: `Banner ${status} successfully`,
      data: banner,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update banner approval status",
      error: error.message,
    });
  }
};

// Get banner by ID
const getBannerById = async (req, res) => {
  try {
    const { id } = req.params;

    const banner = await Banner.findByPk(id, {
      include: [
        {
          model: Store,
          as: "store",
          attributes: ["id", "name"], // include only needed fields
        },
        {
          model: Seller,
          as: "seller",
          attributes: ["id", "first_name", "last_name", "email"],
        },
      ],
    });

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    const bannerData = banner.toJSON();

    // Convert image path to full URL
    if (bannerData.image) {
      bannerData.image = config.getImageUrl(
        `${UPLOADS_DIR}/${bannerData.image}`
      );
    }

    res.json({
      success: true,
      data: bannerData,
    });
  } catch (error) {
    console.error("Get banner error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch banner",
      error: error.message,
    });
  }
};

const toggleBannerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const banner = await Banner.findByPk(id);
    if (!banner) {
      return res
        .status(404)
        .json({ success: false, message: "Banner not found" });
    }
    const newStatus = !banner.is_active;
    await banner.update({ is_active: newStatus });
    res.json({
      success: true,
      message: `Banner ${newStatus ? "activated" : "deactivated"}`,
      data: { is_active: newStatus },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to toggle status",
      error: error.message,
    });
  }
};

const toggleBannerFeatured = async (req, res) => {
  try {
    const { id } = req.params;
    const banner = await Banner.findByPk(id);
    if (!banner) {
      return res
        .status(404)
        .json({ success: false, message: "Banner not found" });
    }
    const newFeatured = !banner.is_featured;
    await banner.update({ is_featured: newFeatured });
    res.json({
      success: true,
      message: `Banner ${newFeatured ? "featured" : "unfeatured"}`,
      data: { is_featured: newFeatured },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to toggle featured status",
      error: error.message,
    });
  }
};

module.exports = {
  upload,
  createBanner,
  getBanners,
  getBannerById,
  updateBanner,
  deleteBanner,
  toggleBannerStatus,
  toggleBannerFeatured,
  getBannersByStoreAndSeller,
  updateApprovalStatus,
};
