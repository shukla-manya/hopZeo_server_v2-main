// routes/promotionalBanners.js

const express = require("express");
const router = express.Router();
const promotionalBannerController = require("../controllers/promotionalBannerController");
// const { authenticate, adminOnly } = require('../middleware/auth'); // You can add auth middleware here

// --- Public Route (for frontend to display active banners) ---
router.get("/active", promotionalBannerController.getActivePromotionalBanners);

// --- Admin Routes (all routes below should be protected) ---
// router.use(authenticate, adminOnly); // Uncomment this line to protect admin routes

// GET /api/promotional-banners/ (Admin: Get all banners with pagination)
router.get("/", promotionalBannerController.getAllPromotionalBanners);

// POST /api/promotional-banners/ (Admin: Create a new banner)
router.post("/", promotionalBannerController.createPromotionalBanner);

// PUT /api/promotional-banners/:id (Admin: Update an existing banner)
// NOTE: We use PUT here for full updates, but your controller also supports PATCH-style partial updates.
router.put("/:id", promotionalBannerController.updatePromotionalBanner);

// DELETE /api/promotional-banners/:id (Admin: Delete a banner)
router.delete("/:id", promotionalBannerController.deletePromotionalBanner);

// PATCH /api/promotional-banners/:id/toggle-status (Admin: Toggle active status)
router.patch("/:id/toggle-status", promotionalBannerController.togglePromotionalBannerStatus);

module.exports = router;