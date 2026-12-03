/* controllers/reviewController.js */

const { Review, Product, Order, OrderItem, User, sequelize } = require("../models");
const { Op } = require("sequelize");
const updateProductRating = async (productId) => {
  try {
    const stats = await Review.findOne({
      where: {
        productId,
        isApproved: true,
      },
      attributes: [
        [sequelize.fn("AVG", sequelize.col("rating")), "avgRating"],
        [sequelize.fn("COUNT", sequelize.col("id")), "totalReviews"],
      ],
      raw: true,
    });

    const avgRating = parseFloat(stats?.avgRating || 0).toFixed(2);
    const totalReviews = parseInt(stats?.totalReviews || 0);

    await Product.update(
      {
        rating: avgRating,
        total_reviews: totalReviews,
      },
      { where: { id: productId } }
    );

    console.log(`Updated product ${productId} rating to ${avgRating} (${totalReviews} reviews)`);
  } catch (error) {
    console.error(` Error updating product rating for ${productId}:`, error);
  }
};
exports.createReview = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { productId, orderId, rating, comment, title } = req.body;
    const customerId = req.user.id;

    if (!productId || !rating) {
      return res.status(400).json({
        success: false,
        message: "Product ID and rating are required.",
      });
    }

    let isVerified = false;

    // Is this a "Verified Purchase"
    if (orderId) {
      const order = await Order.findOne({
        where: { id: orderId, customerId },
        transaction: t,
      });

      if (order) {
        const orderItem = await OrderItem.findOne({
          where: { orderId: order.id, productId },
          transaction: t,
        });
        if (orderItem) isVerified = true;
      }
    }

    // Prevent duplicate review for same product/order
    if (orderId) {
      const existingReview = await Review.findOne({
        where: { customerId, productId, orderId },
        transaction: t,
      });
      if (existingReview) {
        await t.rollback();
        return res.status(409).json({
          success: false,
          message: "You have already reviewed this product from this order.",
        });
      }
    }

    // Create the review (pending admin approval)
    const newReview = await Review.create(
      {
        customerId,
        productId,
        orderId: orderId || null,
        rating: parseInt(rating, 10),
        title,
        comment,
        isVerified,
        isApproved: false,
        reviewedAt: new Date(),
      },
      { transaction: t }
    );

    await t.commit();

    res.status(201).json({
      success: true,
      message: "Review submitted successfully and is pending approval.",
      data: newReview,
    });
  } catch (error) {
    await t.rollback();
    console.error("Create review error:", error);
    res.status(500).json({ success: false, message: "Failed to create review." });
  }
};
/**
 * Get all approved reviews for a specific product.
 * GET /api/reviews/product/:productId
 * Auth: Public
 */exports.getReviewsByProduct = async (req, res) => {
  try {
    const { productId } = req.params;

    const reviews = await Review.findAll({
      where: { productId, isApproved: true },
      include: [
        {
          model: User,
          as: "customer",
          attributes: ["first_name", "last_name", "profile_image"],
        },
      ],
      order: [["reviewedAt", "DESC"]],
    });

    res.status(200).json({
      success: true,
      data: reviews,
    });
  } catch (error) {
    console.error(" Get reviews error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch reviews." });
  }
};

/**
 * **(NEW/REQUIRED for "All Reviews" tab)**
 * Get ALL reviews for admin panel with pagination and filters.
 * GET /api/reviews/admin/all
 * Auth: Admin
 */
exports.getAllReviews = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      productId = "",
      customerId = "",
      status = "", // 'approved', 'pending', or '' (all)
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const whereClause = {};

    if (search) {
      whereClause.comment = { [Op.like]: `%${search}%` };
    }
    if (productId) {
      whereClause.productId = productId;
    }
    if (customerId) {
      whereClause.customerId = customerId;
    }
    if (status === "approved") {
      whereClause.isApproved = true;
    } else if (status === "pending") {
      whereClause.isApproved = false;
    }
    // If status is '', we don't add any 'isApproved' filter, fetching all.

    const { count, rows } = await Review.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: "customer",
          attributes: ["id", "first_name", "last_name", "email"],
        },
        {
          model: Product,
          as: "product",
          attributes: ["id", "name", "image_1"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: parseInt(limit),
      offset: offset,
      distinct: true, // Important for paginating with includes
    });

    res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(count / parseInt(limit)),
        totalItems: count,
      },
    });
  } catch (error) {
    console.error("Get all admin reviews error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch reviews." });
  }
};


/**
 * Get all pending reviews for admin moderation.
 * GET /api/reviews/pending
 * Auth: Admin
 */
exports.getPendingReviews = async (req, res) => {
  try {
    // --- ADDED PAGINATION ---
    const { page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows } = await Review.findAndCountAll({ // Changed to findAndCountAll
      where: { isApproved: false },
      include: [
        {
          model: User,
          as: "customer",
          attributes: ["first_name", "email"],
        },
        {
          model: Product,
          as: "product",
          attributes: ["id", "name"],
        },
      ],
      order: [["createdAt", "ASC"]],
      limit: parseInt(limit),
      offset: offset,
    });

    res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(count / parseInt(limit)),
        totalItems: count,
      },
    });
  } catch (error) {
    console.error("Get pending reviews error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch pending reviews." });
  }
};

/**
 * Approve or reject a review.
 * PATCH /api/reviews/moderate/:id
 * Auth: Admin
 */
exports.moderateReview = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { approve } = req.body;

    const review = await Review.findByPk(id, { transaction: t });
    if (!review) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Review not found." });
    }

    const productId = review.productId;

    if (approve === true) {
      await review.update({ isApproved: true }, { transaction: t });
    } else {
      await review.destroy({ transaction: t });
    }

    await t.commit();

    await updateProductRating(productId);

    res.status(200).json({
      success: true,
      message: `Review has been ${approve ? "approved" : "rejected"}.`,
    });
  } catch (error) {
    await t.rollback();
    console.error("Moderate review error:", error);
    res.status(500).json({ success: false, message: "Failed to moderate review." });
  }
};
/**
 * Update an existing review (by its owner).
 * PUT /api/reviews/:id
 * Auth: User
 */
exports.updateUserReview = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { rating, comment, title } = req.body;
    const customerId = req.user.id;

    const review = await Review.findByPk(id, { transaction: t });
    if (!review) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Review not found." });
    }

    if (review.customerId !== customerId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "You are not authorized to edit this review.",
      });
    }

    const productId = review.productId;

    await review.update(
      {
        rating: parseInt(rating, 10) || review.rating,
        title: title || review.title,
        comment: comment || review.comment,
        isApproved: false, // Needs re-approval
        reviewedAt: new Date(),
      },
      { transaction: t }
    );

    await t.commit();

    await updateProductRating(productId);

    res.status(200).json({
      success: true,
      message: "Review updated successfully and is pending re-approval.",
      data: review,
    });
  } catch (error) {
    await t.rollback();
    console.error("Update review error:", error);
    res.status(500).json({ success: false, message: "Failed to update review." });
  }
};

/**
 * Delete a review.
 * DELETE /api/reviews/:id
 * Auth: User (owner) or Admin
 */
exports.deleteReview = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const customerId = req.user.id;
    const userRole = req.user.role;

    const review = await Review.findByPk(id, { transaction: t });
    if (!review) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Review not found." });
    }

    // Allow deletion if user is the owner OR if user is an admin
    if (review.customerId !== customerId && userRole !== "admin") {
      await t.rollback();
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this review.",
      });
    }

    const productId = review.productId;

    await review.destroy({ transaction: t });
    await t.commit();

    await updateProductRating(productId);

    res.status(200).json({
      success: true,
      message: "Review deleted successfully.",
    });
  } catch (error) {
    await t.rollback();
    console.error(" Delete review error:", error);
    res.status(500).json({ success: false, message: "Failed to delete review." });
  }
};