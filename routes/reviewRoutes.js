const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { authenticateToken } = require('../middleware/userAuth.js');

// A simple middleware to check for admin role (you can replace this with your existing admin auth)
const requireAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        return res.status(403).json({ success: false, message: 'Admin access required.' });
    }
};

// --- Public Route ---
// READ all approved reviews for a product
// GET /api/reviews/product/:productId
router.get('/product/:productId', reviewController.getReviewsByProduct);

// --- User (Authenticated) Routes ---
router.use(authenticateToken); // All routes below this line require a user to be logged in

// CREATE a new review
// POST /api/reviews
router.post('/', reviewController.createReview);

// UPDATE a review (user can edit their *own* review)
// PUT /api/reviews/:id
router.put('/:id', reviewController.updateUserReview);

// DELETE a review (user can delete their *own* review OR admin can delete)
// DELETE /api/reviews/:id
router.delete('/:id', reviewController.deleteReview);


// --- Admin (Authenticated) Routes ---

// **(NEW/REQUIRED for "All Reviews" tab)**
// GET /api/reviews/admin/all
router.get('/admin/all', requireAdmin, reviewController.getAllReviews);

// READ all pending reviews for moderation
// GET /api/reviews/pending
router.get('/pending', requireAdmin, reviewController.getPendingReviews);

// UPDATE a review (admin approves or rejects)
// PATCH /api/reviews/moderate/:id
router.patch('/moderate/:id', requireAdmin, reviewController.moderateReview);

module.exports = router;