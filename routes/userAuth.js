const express = require('express');
const router = express.Router();
const userAuthController = require('../controllers/userAuthController');
const { authenticateToken, rateLimit } = require('../middleware/userAuth');

// Apply rate limiting to all auth routes
router.use(rateLimit(50, 15 * 60 * 1000)); // 50 requests per 15 minutes

// Public routes (no authentication required)
router.post('/signup', userAuthController.signupValidation, userAuthController.signup);
router.post('/login', userAuthController.loginValidation, userAuthController.login);
router.post('/verify-otp', userAuthController.otpValidation, userAuthController.verifyOTP);

// Protected routes (authentication required)
router.use(authenticateToken); // Apply middleware to all routes below

router.get('/profile', userAuthController.getProfile);
router.put('/profile', userAuthController.updateProfile);
router.post('/change-password', userAuthController.changePassword);
router.post('/logout', userAuthController.logout);
router.post('/refresh-token', userAuthController.refreshToken);
router.delete("/delete", userAuthController.deleteUser);
router.get(
  "/me/recently-viewed",
  userAuthController.getRecentlyViewed
);
router.post("/me/recently-viewed", userAuthController.addRecentlyViewed);

router.get(
  "/me/recent-searches",
  userAuthController.getRecentSearches
);
router.delete(
  "/me/recently-viewed/:productId",
  userAuthController.removeRecentlyViewed
);
router.post(
  "/me/recent-searches",
  userAuthController.addRecentSearch
);

router.delete(
  "/me/recent-searches",
  userAuthController.clearRecentSearches
);

module.exports = router;