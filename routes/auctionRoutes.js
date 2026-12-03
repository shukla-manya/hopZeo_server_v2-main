// routes/auctionRoutes.js
const express = require("express");
const router = express.Router();
const { runAuction } = require("../controllers/auctionController");

router.get("/run-auction", runAuction);

module.exports = router;
