const Product = require("../models/Product"); // make sure this is imported
const Wishlist = require("../models/Wishlist");
const WishlistItem = require("../models/WishlistItem");

exports.getWishlist = async (req, res) => {
  try {
    const wishlist = await Wishlist.findOne({
      where: { customer_id: req.user.id }, // must match DB column
      include: [
        {
          model: WishlistItem,
          as: "items",
          include: [
            {
              model: Product,
              as: "product", // must match association alias
              attributes: [
                "id",
                "name",
                "slug",
                "description",
                "selling_price",
                "mrp",
                "quantity",
                "category_id",
                "store_id",
                "image_1",
                "image_2",
                "image_3",
                "image_4",
                "image_5",
                "image_6",
                "image_7",
                "image_8",
                "image_9",
                "image_10",
                "video_1",
                "video_2",
                "product_code",
                "sku_id",
                "brand_id",
                "rating",
                "total_reviews",
              ],
            },
          ],
        },
      ],
    });

    res.json(wishlist || { items: [] });
  } catch (err) {
    console.error("getWishlist error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/wishlist/add
 */
exports.addToWishlist = async (req, res) => {
  try {
    const { product_id, store_id } = req.body;
    const customerId = req.user?.id; // from auth middleware

    if (!customerId) {
      return res
        .status(401)
        .json({ error: "Unauthorized: customerId missing" });
    }

    if (!product_id || !store_id) {
      return res
        .status(400)
        .json({ error: "product_id and store_id are required" });
    }

    // Get or create wishlist
    const [wishlist] = await Wishlist.findOrCreate({
      where: { customerId }, // ✅ use model attribute name
      defaults: { customerId },
    });

    // Check if product already exists in wishlist
    let item = await WishlistItem.findOne({
      where: {
        wishlistId: wishlist.id,
        productId: product_id,
        storeId: store_id,
      },
    });

    if (item) {
      return res.status(200).json({ message: "Item already in wishlist" });
    }

    // Add new item
    item = await WishlistItem.create({
      wishlistId: wishlist.id,
      productId: product_id,
      storeId: store_id,
    });

    res.status(201).json({ message: "Item added to wishlist", item });
  } catch (err) {
    console.error("addToWishlist error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * DELETE /api/wishlist/remove/:id
 */
exports.removeFromWishlist = async (req, res) => {
  try {
    const { id } = req.params; // wishlist item id
    await WishlistItem.destroy({ where: { id } });
    res.json({ message: "Item removed from wishlist" });
  } catch (err) {
    console.error("removeFromWishlist error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * DELETE /api/wishlist/clear
 */
exports.clearWishlist = async (req, res) => {
  try {
    const userId = req.user.id;
    const wishlist = await Wishlist.findOne({ where: { customer_id: userId } });

    if (!wishlist) return res.json({ message: "Wishlist already empty" });

    await WishlistItem.destroy({ where: { wishlistId: wishlist.id } });
    res.json({ message: "Wishlist cleared" });
  } catch (err) {
    console.error("clearWishlist error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};
