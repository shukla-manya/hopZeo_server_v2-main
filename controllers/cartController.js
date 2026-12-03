const { Cart, CartItem, Product } = require("../models");
async function buildCartResponse(userId) {
  // Get or create cart
  const [cart] = await Cart.findOrCreate({ where: { customer_id: userId } });
  // Fetch cart items
  const items = await CartItem.findAll({
    where: { cartId: cart.id },
    include: [
      {
        model: Product,
        as: "product", // must match 'as' in association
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
  });
  const cartItems = items.map((i) => ({
    id: i.productId,
    product: i.product,
    price: parseFloat(i.price),
    selling_price: parseFloat(i.sellingPrice),
    quantity: i.quantity,
    store_id: i.storeId,
  }));

  const totalAmount = cartItems.reduce(
    (sum, it) => sum + it.selling_price * it.quantity,
    0
  );

  return {
    cartId: cart.id,
    cartItems,
    totalAmount: parseFloat(totalAmount.toFixed(2)),
    itemCount: cartItems.length,
  };
}

/**
 * GET /api/cart
 * Fetch current user’s cart
 */
exports.getCart = async (req, res) => {
  try {
    const response = await buildCartResponse(req.user.id);
    res.json(response);
  } catch (err) {
    console.error("getCart error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/cart
 * Add item to cart
 */
exports.addToCart = async (req, res) => {
  try {
    const { product_id, store_id, quantity } = req.body;
    const userId = req.user.id;

    if (!product_id || !store_id || !quantity) {
      return res
        .status(400)
        .json({ error: "product_id, store_id, and quantity are required" });
    }

    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty <= 0) {
      return res
        .status(400)
        .json({ error: "quantity must be a positive integer" });
    }

    // get or create cart
    const [cart] = await Cart.findOrCreate({ where: { customer_id: userId } });

    // Check if item already exists in this cart
    let item = await CartItem.findOne({
      where: { cartId: cart.id, productId: product_id, storeId: store_id },
    });

    if (item) {
      // Update quantity
      item.quantity += qty;
      await item.save();
    } else {
      // In real app: fetch price/sellingPrice from Product service
      const price = 199.99;
      const sellingPrice = 179.99;

      item = await CartItem.create({
        cartId: cart.id,
        productId: product_id,
        storeId: store_id,
        quantity: qty,
        price,
        sellingPrice,
      });
    }

    const response = await buildCartResponse(userId);
    res.json({ message: "Item added to cart", ...response });
  } catch (err) {
    console.error("addToCart error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * PUT /api/cart/:productId
 * Update quantity of an item
 */
exports.updateQuantity = async (req, res) => {
  try {
    const userId = req.user.id;
    const { productId } = req.params;
    const { quantity } = req.body;

    if (quantity === undefined) {
      return res.status(400).json({ error: "quantity is required" });
    }

    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty < 0) {
      return res
        .status(400)
        .json({ error: "quantity must be a non-negative integer" });
    }

    const [cart] = await Cart.findOrCreate({ where: { customer_id: userId } });

    const item = await CartItem.findOne({
      where: { cartId: cart.id, productId },
    });
    if (!item) return res.status(404).json({ error: "Product not in cart" });

    if (qty === 0) {
      await item.destroy();
      const response = await buildCartResponse(userId);
      return res.json({ message: "Item removed", ...response });
    }

    item.quantity = qty;
    await item.save();

    const response = await buildCartResponse(userId);
    res.json({ message: "Quantity updated", ...response });
  } catch (err) {
    console.error("updateQuantity error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * DELETE /api/cart/:productId
 * Remove an item from cart
 */
exports.removeFromCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { productId } = req.params;

    const [cart] = await Cart.findOrCreate({ where: { customer_id: userId } });

    const item = await CartItem.findOne({
      where: { cartId: cart.id, productId },
    });
    if (!item) return res.status(404).json({ error: "Product not in cart" });

    await item.destroy();

    const response = await buildCartResponse(userId);
    res.json({ message: "Item removed", ...response });
  } catch (err) {
    console.error("removeFromCart error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * DELETE /api/cart
 * Clear entire cart
 */
exports.clearCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const [cart] = await Cart.findOrCreate({ where: { customer_id: userId } });

    await CartItem.destroy({ where: { cartId: cart.id } });

    res.json({
      message: "Cart cleared",
      cartItems: [],
      totalAmount: 0,
      itemCount: 0,
    });
  } catch (err) {
    console.error("clearCart error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
};
