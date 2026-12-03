const express = require("express");
const router = express.Router();
const {
  createWithdrawRequest,
  getWithdrawRequestsByStore,
  deleteWithdrawRequest,
  getAllWithdrawRequests,
  updateWithdrawStatus,
  bulkDeleteWithdrawRequests,
  bulkUpdateWithdrawStatus,
  bulkApproveWithdraw,
  exportWithdrawCSV,
} = require("../controllers/withdrawController");
router.get("/all", getAllWithdrawRequests);
router.post("/create", createWithdrawRequest);
router.get("/:store_id", getWithdrawRequestsByStore);
router.delete("/delete/:id", deleteWithdrawRequest);
router.patch("/:id/status", updateWithdrawStatus);
router.post("/bulk-delete", bulkDeleteWithdrawRequests);
router.post("/bulk-status", bulkUpdateWithdrawStatus);
router.post("/bulk-approve", bulkApproveWithdraw);
router.get("/export-csv", exportWithdrawCSV);
module.exports = router;
