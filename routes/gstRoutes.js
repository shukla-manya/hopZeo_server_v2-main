const express = require("express");
const router = express.Router();
const gstController = require("../controllers/gstController");

// Jab /api/gst/verify par POST request aayegi, toh yeh route chalega
router.post("/verify", gstController.verifyGstin);

module.exports = router;