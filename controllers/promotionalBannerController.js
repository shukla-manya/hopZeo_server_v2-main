// controllers/promotionalBannerController.js

const PromotionalBanner = require("../models/PromotionalBanner");
const { Op } = require("sequelize");
const multer = require("multer");
const path = require("path");
const fs = require("fs").promises;

// --- Configuration ---
const UPLOADS_DIR = "uploads/promotional_banners";
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

// --- Multer Setup for Image Uploads ---

// Ensure the uploads directory exists asynchronously
const setupUploadsDir = async () => {
    try {
        await fs.mkdir(path.join(__dirname, '..', UPLOADS_DIR), { recursive: true });
    } catch (error) {
        console.error("Error creating promotional banner upload directory:", error);
    }
};
setupUploadsDir();

// Configure multer storage to save files with unique names
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOADS_DIR);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, "promo-" + uniqueSuffix + path.extname(file.originalname));
    },
});

// Filter to allow only specific image types
const fileFilter = (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error("Invalid file type. Only JPEG, PNG, WebP, and GIF allowed."), false);
    }
};

// Initialize multer with the defined storage, filter, and limits
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
}).single("image"); // This expects a single file field named 'image' in the form-data

// --- Helper Function to Safely Delete Files ---
const deleteImageFile = async (filename) => {
    if (!filename) return;
    try {
        // Construct the full path to the file for safe deletion
        const imagePath = path.join(__dirname, "..", UPLOADS_DIR, path.basename(filename));
        await fs.unlink(imagePath);
        console.log(`Deleted image file: ${imagePath}`);
    } catch (error) {
        // If the file doesn't exist, we don't need to throw an error.
        if (error.code !== 'ENOENT') {
            console.error(`Error deleting image file ${filename}:`, error);
        }
    }
};

// --- Controller Methods ---

/**
 * Create a new promotional banner.
 * Handles image upload and database record creation.
 */
exports.createPromotionalBanner = (req, res) => {
    upload(req, res, async (err) => {
        // Handle multer-specific errors
        if (err) {
            return res.status(400).json({ success: false, message: `Image upload error: ${err.message}` });
        }
        // Ensure an image was uploaded
        if (!req.file) {
            return res.status(400).json({ success: false, message: "Banner image is required" });
        }

        try {
            const { title, link_url, button_text, is_active, sort_order } = req.body;

            // Validate required text fields
            if (!title || !link_url) {
                await deleteImageFile(req.file.filename); // Clean up the uploaded file if validation fails
                return res.status(400).json({ success: false, message: "Title and Link URL are required" });
            }

            // Create the database record, storing only the filename
            const newBanner = await PromotionalBanner.create({
                title,
                image: req.file.filename,
                link_url,
                button_text: button_text || null,
                is_active: is_active ? (is_active === 'true') : true,
                sort_order: parseInt(sort_order) || 0,
            });

            res.status(201).json({ success: true, message: "Promotional Banner created successfully", data: newBanner });
        } catch (error) {
            // If database insertion fails, delete the orphaned image file
            if (req.file) {
                await deleteImageFile(req.file.filename);
            }
            console.error("Create Promo Banner Error:", error);
            res.status(500).json({ success: false, message: "Failed to create banner", error: error.message });
        }
    });
};

/**
 * Get all active banners for the frontend.
 * Limited to a few banners sorted by sort_order.
 */
exports.getActivePromotionalBanners = async (req, res) => {
     try {
        // Default to a limit of 5 active banners, which can be overridden by a query param
        const limit = parseInt(req.query.limit) || 5;
        const banners = await PromotionalBanner.findAll({
            where: { is_active: true },
            order: [["sort_order", "ASC"], ["created_at", "DESC"]],
            limit: limit
        });

        res.json({ success: true, data: banners });
    } catch (error) {
        console.error("Get Active Promo Banners Error:", error);
        res.status(500).json({ success: false, message: "Failed to fetch active banners", error: error.message });
    }
};

/**
 * Get all banners for the admin panel with pagination and search.
 */
exports.getAllPromotionalBanners = async (req, res) => {
     try {
        const { page = 1, limit = 10, search = '' } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);
        
        // Search by title if a search term is provided
        const whereClause = search ? { title: { [Op.like]: `%${search}%` } } : {};

        const { count, rows: banners } = await PromotionalBanner.findAndCountAll({
            where: whereClause,
            order: [["sort_order", "ASC"], ["created_at", "DESC"]],
            limit: parseInt(limit),
            offset: offset,
        });

        res.json({
            success: true,
            data: banners,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(count / parseInt(limit)),
                totalItems: count,
            },
        });
    } catch (error) {
        console.error("Get All Promo Banners Error:", error);
        res.status(500).json({ success: false, message: "Failed to fetch all banners", error: error.message });
    }
};

/**
 * Update an existing promotional banner.
 * Can handle updates to text fields and/or the image.
 */
exports.updatePromotionalBanner = (req, res) => {
    upload(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ success: false, message: `Image upload error: ${err.message}` });
        }

        try {
            const { id } = req.params;
            const banner = await PromotionalBanner.findByPk(id);

            if (!banner) {
                if (req.file) await deleteImageFile(req.file.filename); // Clean up new file if banner doesn't exist
                return res.status(404).json({ success: false, message: "Banner not found" });
            }

            const updateData = { ...req.body };
            
            // If a new image is uploaded, handle file replacement
            if (req.file) {
                // Get the raw file name from the model to delete the old one
                const oldImageFilename = banner.getDataValue('image'); 
                updateData.image = req.file.filename;
                if (oldImageFilename) {
                    await deleteImageFile(oldImageFilename);
                }
            }

            // Apply the updates to the banner instance
            await banner.update(updateData);

            res.json({ success: true, message: "Promotional Banner updated successfully", data: banner });
        } catch (error) {
             if (req.file) await deleteImageFile(req.file.filename); // Clean up the newly uploaded file on error
            console.error("Update Promo Banner Error:", error);
            res.status(500).json({ success: false, message: "Failed to update banner", error: error.message });
        }
    });
};

/**
 * Delete a promotional banner and its associated image file.
 */
exports.deletePromotionalBanner = async (req, res) => {
    try {
        const { id } = req.params;
        const banner = await PromotionalBanner.findByPk(id);

        if (!banner) {
            return res.status(404).json({ success: false, message: "Banner not found" });
        }

        // Get the raw filename before deleting the record
        const imageFilename = banner.getDataValue('image'); 
        
        // Delete the image file from the server
        if (imageFilename) {
            await deleteImageFile(imageFilename);
        }

        // Delete the record from the database
        await banner.destroy();

        res.json({ success: true, message: "Promotional Banner deleted successfully" });
    } catch (error) {
        console.error("Delete Promo Banner Error:", error);
        res.status(500).json({ success: false, message: "Failed to delete banner", error: error.message });
    }
};

/**
 * Toggle the active status of a banner.
 */
exports.togglePromotionalBannerStatus = async (req, res) => {
     try {
        const { id } = req.params;
        const banner = await PromotionalBanner.findByPk(id);
        if (!banner) {
            return res.status(404).json({ success: false, message: "Banner not found" });
        }

        // Toggle the 'is_active' field and save
        const newStatus = !banner.is_active;
        await banner.update({ is_active: newStatus });

        res.json({ 
            success: true, 
            message: `Status updated to ${newStatus ? 'active' : 'inactive'}`, 
            data: banner 
        });
    } catch (error) {
        console.error("Toggle Promo Banner Status Error:", error);
        res.status(500).json({ success: false, message: "Failed to toggle status", error: error.message });
    }
};