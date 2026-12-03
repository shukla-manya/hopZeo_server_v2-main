const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const AdminCampaign = require("./AdminCampaign");
const Product = require("./Product");
const CampaignMetric = require("./CampaignMatrix");
const Store = require("./Store");

const Campaign = sequelize.define(
  "Campaign",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    seller_id: { type: DataTypes.STRING(36), allowNull: false },
    store_id: { type: DataTypes.STRING(36), allowNull: true },
    admin_campaign_id: { type: DataTypes.INTEGER, allowNull: false },
    objective: {
      type: DataTypes.ENUM("Product Boost", "Store Visit", "Brand Awareness"),
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    targetType: {
      type: DataTypes.ENUM("PIN Code", "City", "State", "Nationwide"),
      allowNull: false,
      field: "target_type", // <-- maps camelCase JS to snake_case DB
    },
    categories: { type: DataTypes.JSON, allowNull: false },
    budgetType: {
      type: DataTypes.ENUM("Daily", "Lifetime"),
      allowNull: false,
      field: "budgetType",
    },
    dailyBudget: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      field: "dailyBudget",
    },
    biddingType: {
      type: DataTypes.ENUM("CPC", "CPM"),
      allowNull: false,
      field: "biddingType",
    },
    maxBid: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      field: "maxBid",
    },
    startDate: { type: DataTypes.DATE, allowNull: false, field: "startDate" },
    endDate: { type: DataTypes.DATE, allowNull: false, field: "endDate" },
    timeTargeting: {
      type: DataTypes.JSON,
      allowNull: true,
      field: "timeTargeting",
    },
    areaTargeting: {
      type: DataTypes.JSON,
      allowNull: true,
      field: "areaTargeting",
    },
    creative: { type: DataTypes.STRING(255) },
    productId: {
      type: DataTypes.STRING(36),
      allowNull: true,
      field: "productId",
    },
   
  },
  {
    tableName: "campaigns",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);
// Campaign.belongsTo(AdminCampaign, {
//   foreignKey: "admin_campaign_id",
//   as: "adminCampaign", // this is the alias used in your include
// });
// Campaign.belongsTo(Product, {
//   foreignKey: "productId",
//   as: "product",
// });
// Campaign.belongsTo(Store, {
//   foreignKey: "store_id",
//   as: "store",
// });

// Campaign.hasMany(CampaignMetric, {
//   foreignKey: "campaign_id",
//   as: "metrics",
// });
module.exports = Campaign;
