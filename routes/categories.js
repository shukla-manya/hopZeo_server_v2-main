// routes/categories.js
const express = require("express");
const router = express.Router();
const multer = require("multer");
const categoryController = require("../controllers/categoryController");

// Multer configuration for image upload (logo & banner)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed!"), false);
    }
  },
});

// ==================== CORE CATEGORY ROUTES ====================

router.get("/export/all", categoryController.exportCategories);           // Export all as JSON
router.get("/", categoryController.getCategories);                        // List all with pagination
router.get("/:id", categoryController.getCategory);                       // Get one by ID

router.post(
  "/",
  upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "banner", maxCount: 1 },
  ]),
  categoryController.createCategory
);

router.put(
  "/:id",
  upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "banner", maxCount: 1 },
  ]),
  categoryController.updateCategory
);

router.delete("/:id", categoryController.deleteCategory);

// ==================== INDIVIDUAL TOGGLE VISIBILITY ====================

router.patch("/:id/toggle", categoryController.toggleCategoryStatus);                    // Level 1
router.patch("/subcategory/:id/toggle", categoryController.toggleSubCategoryStatus);      // Level 2
router.patch("/sub-subcategory/:id/toggle", categoryController.toggleSubcategoryChildStatus); // Level 3

// ==================== BULK HIDE / SHOW ENTIRE TREES ====================

// Hide entire tree: Main + All Sub + All Level-3
router.patch("/hide-tree/:id", categoryController.hideCategoryTree);

// Show entire tree again
router.patch("/show-tree/:id", categoryController.showCategoryTree);

// Hide all Level-3 under a specific SubCategory
router.patch(
  "/subcategory/:subCategoryId/hide-children",
  categoryController.hideAllChildrenOfSubCategory
);

// Optional: Show all Level-3 under a SubCategory (if you ever add it)
// router.patch("/subcategory/:subCategoryId/show-children", categoryController.showAllChildrenOfSubCategory);

// ==================== GLOBAL LEVEL-3 BULK ACTIONS (Optional but Recommended) ====================

// Hide ALL Level-3 items site-wide (very powerful!)
router.patch("/level3/hide-all", async (req, res) => {
  try {
    await require("../models/SubcategoryChild").update(
      { is_active: false },
      { where: {} }
    );
    res.json({ success: true, message: "All Level-3 items hidden globally" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Show ALL Level-3 items site-wide
router.patch("/level3/show-all", async (req, res) => {
  try {
    await require("../models/SubcategoryChild").update(
      { is_active: true },
      { where: {} }
    );
    res.json({ success: true, message: "All Level-3 items shown globally" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;