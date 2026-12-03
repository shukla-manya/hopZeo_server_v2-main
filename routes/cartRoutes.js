// routes/cartRoutes.js
const express = require("express");
const router = express.Router();
const cartController = require("../controllers/cartController.js");
const { authenticateToken } = require("../middleware/userAuth.js");

// All routes in this file require authentication
router.use(authenticateToken);

// GET /api/cart - Get current user's cart
router.get("/", cartController.getCart);

// POST /api/cart - Add item to cart
router.post("/", cartController.addToCart);

// PUT /api/cart/:productId - Update item quantity
router.put("/:productId", cartController.updateQuantity);

// DELETE /api/cart/:productId - Remove a single item from cart
router.delete("/:productId", cartController.removeFromCart);

// DELETE /api/cart - Clear the cart
router.delete("/", cartController.clearCart);

module.exports = router;
