const express = require("express");
const router = express.Router();
const wishlistController = require("../controllers/wishlistController.js");
const { authenticateToken } = require("../middleware/userAuth.js");

// All routes in this file require authentication
router.use(authenticateToken);
// Protected routes
router.get("/", wishlistController.getWishlist);
router.post("/add", wishlistController.addToWishlist);
router.delete("/remove/:id", wishlistController.removeFromWishlist);
router.delete("/clear", wishlistController.clearWishlist);

module.exports = router;
