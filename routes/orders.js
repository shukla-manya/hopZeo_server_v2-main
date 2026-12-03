const express = require("express");
const router = express.Router();
const orderController = require("../controllers/orderController");
const { authenticateToken } = require("../middleware/userAuth.js");
const {
  getOrderServiceability,
  assignCourierAndGenerateAwb,
  generateShiprocketLabel,
  scheduleShiprocketPickup,
} = require("../utils/shiprocketServiceability.js");

// All routes in this file require authentication
router.use(authenticateToken);

// --- STATIC ROUTES FIRST ---
router.post("/", orderController.createOrder);
router.get("/", orderController.getMyOrders);
router.get("/order-list", orderController.getOrderList);
router.get("/store/orders", orderController.getOrdersBySeller);

// 🟢 KEEP REMITTANCE SUMMARY *BEFORE* ANY DYNAMIC ROUTES
router.get("/remittance/summary", orderController.getRemittanceSummary);
router.get(
  "/remittance/admin-history/download",
  orderController.downloadAdminRemittanceHistory
);
router.get(
  "/store/remittance/summary",
  orderController.getSellerRemittanceSummary
);
router.get(
  "/remittance/pending/:sellerId",
  orderController.getSellerPendingAmount
);
router.post("/remittance/transfer", orderController.transferSellerPayment);
router.get(
  "/remittance/admin-history",
  orderController.getAdminRemittanceHistory
);

router.get(
  "/remittance/history/:sellerId",
  orderController.getSellerRemittanceHistory
);

router.get(
  "/remittance/details/:remittanceId",
  orderController.getRemittanceDetails
);
router.get(
  "/remittance/pending-details/:sellerId",
  orderController.getPendingByRemittance
);
router.get(
  "/remittance/details-by-cycle/:sellerId",
  orderController.getRemittanceDetailsByCycle
);
router.get(
  "/remittance/details-by-cycle/:sellerId/download",
  orderController.downloadRemittanceCycleCSV
);

// --- MORE SPECIFIC PARAMETER ROUTES ---
router.get(
  "/:orderNumber/userInvoice",
  orderController.generateCustomerInvoice
);
router.post("/bulk-delete", orderController.bulkDeleteOrders);
router.patch("/:orderId/cancel", orderController.cancelOrder);
router.delete("/:id", orderController.deleteOrder);

// --- GENERIC PARAMETER ROUTES LAST ---
router.put("/:id", orderController.updateOrder);
router.get("/:id", orderController.getOrderById);
router.get("/:id/serviceability", getOrderServiceability);
router.post("/:id/assign-courier", assignCourierAndGenerateAwb);
// routes/orderRoutes.js
router.post("/:id/shiprocket/label", generateShiprocketLabel);
// routes/orderRoutes.js
router.post("/:id/shiprocket/schedule-pickup", scheduleShiprocketPickup);

router.patch("/:id/confirm", orderController.confirmOrder);
router.get("/:id/invoice", orderController.generateInvoice);
router.get("/:id/label", orderController.generateLabel);

module.exports = router;
