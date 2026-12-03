const express = require("express");
const router = express.Router();
const {
  getWalletSummary,
  addMoney,
  getTransactions,
  addFromVendor,
} = require("../controllers/CampaignWalletController");

router.get("/:vendor_id", getWalletSummary);
router.post("/add", addMoney);
router.get("/transactions/:vendor_id", getTransactions);
router.post("/from-vendor", addFromVendor);
module.exports = router;
