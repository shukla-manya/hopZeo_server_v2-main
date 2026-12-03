const { Sequelize } = require("sequelize");
const { sequelize } = require("../config/database");
// Import all models
const User = require("./User");
const Store = require("./Store");
const Product = require("./Product");
const Category = require("./Category");
const SubCategory = require("./SubCategory");
const Brand = require("./Brand");
const Attribute = require("./Attribute");
const AttributeValue = require("./AttributeValue");
const ProductVariant = require("./ProductVariant");
const ProductCategory = require("./ProductCategory");
const ProductBrand = require("./ProductBrand");
const ProductAttribute = require("./ProductAttribute");
const ProductMedia = require("./ProductMedia");
const Stock = require("./Stock");
const Media = require("./Media");
const Order = require("./Order");
const OrderItem = require("./OrderItem");
const Address = require("./Address");
const Shipment = require("./Shipment");
const Payment = require("./Payment");
const RefundRequest = require("./RefundRequest");
const Wallet = require("./Wallet");
const Transaction = require("./Transaction");
const Ticket = require("./Ticket");
const Message = require("./Message");
const Banner = require("./Banner");
const Coupon = require("./Coupon");
const Offer = require("./Offer");
const Announcement = require("./Announcement");
const Notification = require("./Notification");
const Page = require("./Page");
const BlogPost = require("./BlogPost");
const Review = require("./Review");
const Like = require("./Like");
const Subscriber = require("./Subscriber");
const Settings = require("./Settings");
const AuditLog = require("./AuditLog");
const OtpVerification = require("./OtpVerification");
const Cart = require("./Cart");
const CartItem = require("./CartItem");
const Size = require("./Size");
const ProductSku = require("./ProductSku");

const WithdrawHistory = require("./WithdrawHistory");
const VendorWallet = require("./VendorWallet");
const CampaignWallet = require("./CampaignWallet");
const WalletTransaction = require("./WalletTransactions");

const SubcategoryChild = require("./SubcategoryChild");
const Bank = require("./Bank");
const WithdrawRequest = require("./WithdrawRequest");
const Campaign = require("./Campaign");
const CampaignMetric = require("./CampaignMatrix");
// <<< HSN MODEL IMPORT>>>
const HsnGstRate = require("./HsnGstRate");
const adAllocation = require("./adAllocation");
const AdminFund = require("./AdminFund");
const CompanyEvent = require("./CampaignEvent");
const CompanyMatrix = require("./CampaignMatrix");
const Colour = require("./Colour");
const RecentlyViewed = require("./RecentlyViewed");
const RecentSearch = require("./RecentSearch");
const CourierCompany = require("./courierCompany");
const Zone = require("./CourierZones");
const CourierRate = require("./courierRates");
const SellerRemittance = require("./sellerRemittance");
const CourierAssignment = require("./CourierAssignment");
const ProductGroup = require("./ProductGroup");
const ProductGroupItem = require("./ProductGroupItems");

// Export sab models + sequelize
module.exports = {
  sequelize,
  Sequelize, // Sequelize
  User,
  Store,
  Product,
  Category,
  SubCategory,
  Brand,
  Attribute,
  AttributeValue,
  ProductVariant,
  ProductCategory,
  ProductBrand,
  ProductAttribute,
  ProductMedia,
  Stock,
  Media,
  Order,
  OrderItem,
  Address,
  Shipment,
  Payment,
  RefundRequest,
  Wallet,
  Transaction,
  Ticket,
  Message,
  Banner,
  Coupon,
  Offer,
  Announcement,
  Notification,
  Page,
  BlogPost,
  Review,
  RecentlyViewed,
  RecentSearch,
  Like,
  Subscriber,
  Settings,
  AuditLog,
  OtpVerification,
  WithdrawHistory,
  Cart,
  CartItem,
  SubcategoryChild,
  Bank,
  WithdrawRequest,

  // <<< HSN MODEL EXPORT: यह लाइन जोड़ी गई है >>>
  HsnGstRate,
  VendorWallet,
  CampaignWallet,
  WalletTransaction,
  Size,
  ProductSku,
  adAllocation,
  AdminFund,
  CompanyEvent,
  CompanyMatrix,
  Colour,
  CourierCompany,
  Zone,
  CourierRate,
  SellerRemittance,
  Campaign,
  CampaignMetric,
  CourierAssignment,
  ProductGroupItem,
  ProductGroup,
};

// // SubCategory -> SubcategoryChild
// SubCategory.hasMany(SubcategoryChild, { as: 'children', foreignKey: 'sub_categories_id' });
// SubcategoryChild.belongsTo(SubCategory, { as: 'parentSubCategory', foreignKey: 'sub_category_id' });

// // Product -> SubCategory
// Product.belongsTo(SubCategory, { as: 'ProductsubCategory', foreignKey: 'sub_category_id' });
// SubCategory.hasMany(Product, { as: 'products', foreignKey: 'sub_category_id' });

// SubCategory -> SubcategoryChild
// SubCategory.hasMany(SubcategoryChild, {
//   as: 'children',          // alias for easy include
//   foreignKey: 'sub_category_id' // make sure this matches the actual column name in SubcategoryChild table
// });

// SubcategoryChild.belongsTo(SubCategory, {
//   as: 'parentSubCategory',
//   foreignKey: 'sub_category_id'
// })
