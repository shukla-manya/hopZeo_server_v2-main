// routes/withdrawHistoryRoutes.js
const express = require("express");
const router = express.Router();
const withdrawHistoryController = require("../controllers/withdrawHistoryController");

// Create
router.post("/create", withdrawHistoryController.createWithdrawHistory);

// Get all
router.get("/all", withdrawHistoryController.getAllWithdrawHistory);

// Update by ID
router.patch("/:id", withdrawHistoryController.updateWithdrawHistory);

// Delete by ID
router.delete("/:id", withdrawHistoryController.deleteWithdrawHistory);

module.exports = router;
