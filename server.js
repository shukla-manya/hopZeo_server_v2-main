// server.js

// Load environment variables from .env file
require("dotenv").config();

//Export routes
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const cron = require("node-cron");
const config = require("./config/app");
const { testConnection } = require("./config/database");
const reviewRoutes = require("./routes/reviewRoutes");
const visualSearchRoutes = require("./routes/visualSearch");
const productGroupRoutes = require("./routes/productGroupRoutes");

// 3. Database setup
const models = require("./models");
const setupAssociations = require("./models/associations");
setupAssociations();
// 4. Express app setup
const PORT = config.PORT;
const path = require("path");
const app = express();

// --- Middleware सेटअप ---
app.use("/static", express.static(path.join(__dirname, "static")));
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
const allowedOrigins = [
  ...(Array.isArray(config.ALLOWED_ORIGINS)
    ? config.ALLOWED_ORIGINS
    : config.ALLOWED_ORIGINS?.split(",") || []),
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5174",
  "https://shopzeo.in",
  "https://www.shopzeo.in",
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "X-API-Key",
    ],
  })
);
app.use(morgan("combined"));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());
const nocache = (req, res, next) => {
  res.header(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.header("Pragma", "no-cache");
  res.header("Expires", "0");
  res.header("Surrogate-Control", "no-store");
  next();
};
app.use("/api", nocache);
app.use(
  session({
    secret: process.env.SESSION_SECRET || "shopzeo-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    },
  })
);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
const fs = require("fs");
const tempDir = path.join(__dirname, "uploads", "temp");
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
  console.log("Created: uploads/temp folder for visual search");
}
const authRoutes = require("./routes/auth");
const userAuthRoutes = require("./routes/userAuth");
const brandRoutes = require("./routes/brands");
const categoryRoutes = require("./routes/categories");
const subCategoryRoutes = require("./routes/subCategoryRoutes");
const productRoutes = require("./routes/products");
const bannerRoutes = require("./routes/banners");
const storeRoutes = require("./routes/stores");
const sellerRoutes = require("./routes/seller");
const cartRoutes = require("./routes/cartRoutes");
const wishlistRoute = require("./routes/wishlistRoutes");
const categoryHierarchyRoutes = require("./routes/categoryHierarchy");
const orderRoutes = require("./routes/orders");
const dashboardRoutes = require("./routes/dashboard");
const paymentRoutes = require("./routes/payments");
const trackOrderRoutes = require("./routes/trackOrder");
const MappingSubcategoryRoute = require("./routes/MappingSubcategoryRoute");
const bulkImportRoutes = require("./routes/bulkImport");
const userRoutes = require("./routes/users");
const bankRoutes = require("./routes/bankRoutes");
const withdrawRequest = require("./routes/withdrawRoutes");
const gstRoutes = require("./routes/gstRoutes");
const hsnRoutes = require("./routes/hsnRoutes");
const campaignWalletRoutes = require("./routes/CampaignWallet");
const withdrawHistoryRoutes = require("./routes/withdrawHistoryRoutes");
const adminDashboardRoutes = require("./routes/adminDashboard");
const campaignRoutes = require("./routes/campaignRoutes");
const adminCampaignRoutes = require("./routes/adminCampaignRoutes");
const auctionRoutes = require("./routes/auctionRoutes");
const adminLocationRoutes = require("./routes/adminLocationRoutes");
const SizeRoutes = require("./routes/sizeRoutes");
const promotionalBannerRoutes = require("./routes/promotionalBanners");
const rotateAdSlots = require("./utils/rotateAdSlots");
const adminFundRoutes = require("./routes/adminFundRoutes");
const sellerAddress = require("./routes/sellerAdress");
const ColourRoutes = require("./routes/colourRoutes");
const warehouseRoutes = require("./routes/warehouseRoutes");
const shippingController = require("./routes/shippingRoutes");
app.use("/api/bank", bankRoutes);
app.use("/api/withdraw-history", withdrawHistoryRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/user-auth", userAuthRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/subcategories", subCategoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/product-groups", productGroupRoutes);
app.use("/api/banners", bannerRoutes);
app.use("/api/stores", storeRoutes);
app.use("/api/sellers", sellerRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/wishlist", wishlistRoute);
app.use("/api/category-hierarchy", categoryHierarchyRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/track", trackOrderRoutes);
app.use("/api/subcategories-item", MappingSubcategoryRoute);
app.use("/api/user", userRoutes);
app.use("/api/withdraw", withdrawRequest);
app.use("/api/gst", gstRoutes);
app.use("/api/hsn", hsnRoutes);
app.use("/api/products", bulkImportRoutes);
app.use("/api/campaign-wallet", campaignWalletRoutes);
app.use("/api/campaigns", campaignRoutes);
app.use("/api/admin-campaigns", adminCampaignRoutes);
app.use("/api/sizes", SizeRoutes);
app.use("/api/auction", auctionRoutes);
app.use("/api/admin/locations", adminLocationRoutes);
app.use("/api/admin-funds", adminFundRoutes);
app.use("/api/seller-addresses", sellerAddress);
app.use("/api/colors", ColourRoutes);
app.use("/api/warehouses", warehouseRoutes);
app.use("/api/admin/courier", shippingController);

// --- ADDED: Mount New Promotional Banner Route ---
app.use("/api/promotional-banners", promotionalBannerRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/visual-search", visualSearchRoutes);

// --- Health Check & Error Handling ---
app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Shopzeo Backend API is running",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});
rotateAdSlots();
// Catch-all 404
app.use("*", (req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Global Error Handler
app.use((error, req, res, next) => {
  console.error("Global Error Handler:", error);
  res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || "Internal server error",
    // Optionally include stack trace in development
    ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
  });
});

//Start the server
const startServer = async () => {
  try {
    await testConnection();
    // await models.sequelize.sync({ alter: true });
    await models.RecentlyViewed.sync({ alter: true });
    await models.RecentSearch.sync({ alter: true });
    app.listen(PORT, () => {
      console.log(` Server running on port ${PORT}`);
      console.log(`Health Check: http://localhost:${PORT}/health`);
    });
  } catch (error) {
    console.error(" Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
