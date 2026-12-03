const express = require("express");
const router = express.Router();
const BankController = require("../controllers/BankController");

// Save or update bank details
router.post("/add", BankController.saveBankDetails);

// Get bank details for a store
router.get("/:store_id", BankController.getBankDetailsByStore);
router.post("/save", BankController.uploadKyc, BankController.saveBankDetails);

// Get bank details by store
router.get("/:store_id", BankController.getBankDetailsByStore);
router.delete("/:store_id", BankController.deleteBankDetailsByStore);
module.exports = router;
