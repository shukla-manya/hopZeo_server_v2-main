// routes/adminFundRoutes.js
const express = require("express");
const router = express.Router();
const {
  getAllFunds,
  getFundById,
  addFund,
  updateFund,
  deleteFund,
  addSpend,
} = require("../controllers/adminFundController");

router.get("/", getAllFunds);
router.get("/:id", getFundById);
router.post("/add-fund", addFund);
router.put("/:id", updateFund);
router.delete("/:id", deleteFund);
router.post("/add-spend", addSpend);

module.exports = router;
