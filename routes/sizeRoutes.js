const express = require("express");
const router = express.Router();
const sizeController = require("../controllers/sizeController");

// Get all sizes (with pagination)
router.get("/", sizeController.getSizes);

// Get single size
router.get("/:id", sizeController.getSizeById);

// Create new size
router.post("/", sizeController.createSize);

// Update existing size
router.put("/:id", sizeController.updateSize);

// Delete size
router.delete("/:id", sizeController.deleteSize);

// Toggle active/inactive
router.patch("/:id/toggle", sizeController.toggleSizeStatus);

module.exports = router;
