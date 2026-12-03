const express = require("express");
const router = express.Router();
const {
  createWithdrawRequest,
  getWithdrawRequestsByStore,
  deleteWithdrawRequest,
} = require("../controllers/withdrawController");

router.post("/create", createWithdrawRequest);
router.get("/:store_id", getWithdrawRequestsByStore);
router.delete("/delete/:id", deleteWithdrawRequest);

module.exports = router;
