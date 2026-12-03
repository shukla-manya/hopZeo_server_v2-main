// routes/adminDashboard.js
const express = require("express");
const router = express.Router();
const { getDashboardCounts } = require("../controllers/adminDashboardController");

// GET /api/admin/dashboard/counts
router.get("/counts", getDashboardCounts);

module.exports = router;
