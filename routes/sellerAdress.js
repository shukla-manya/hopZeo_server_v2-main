// routes/addressRoutes.js
const express = require("express");
const router = express.Router();
const addressController = require("../controllers/sellerAddressController");
// const { authMiddleware } = require("../middlewares/auth"); // your auth

// Seller addresses
router.get(
  "/sellers/:sellerId/addresses",
  addressController.getAddressesForSeller
);
router.post("/sellers/:sellerId/addresses", addressController.createAddress);

// Single address
router.put("/addresses/:id", addressController.updateAddress);
router.delete("/addresses/:id", addressController.deleteAddress);

module.exports = router;
