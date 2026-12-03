const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Banner = sequelize.define(
  "Banner",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },

    title: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Banner title (optional)",
    },

    subtitle: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Banner subtitle",
    },

    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: "Banner description",
    },

    image: {
      type: DataTypes.STRING(500),
      allowNull: false,
      comment: "Banner image path (required)",
    },

    image_alt_text: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Alt text for banner image",
    },

    banner_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
      comment: "Type of banner (main_banner, category_banner, product_banner)",
    },

    resource_type: {
      type: DataTypes.ENUM("Custom", "Product", "Category", "Store"),
      allowNull: false,
      comment: "Type of linked resource (required)",
    },

    resource_id: {
      type: DataTypes.UUID,
      allowNull: false,
      comment: "UUID of the linked resource (Category, Product, or Store)",
    },

    resource_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
      comment: "URL of the resource",
    },

    button_text: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: "Text for call-to-action button",
    },

    button_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
      comment: "URL for call-to-action button",
    },

    start_date: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: "Start date for banner display",
    },

    end_date: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: "End date for banner display",
    },

    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: "Whether banner is active",
    },

    approval_status: {
      type: DataTypes.ENUM("pending", "approved", "denied"),
      defaultValue: "pending",
    },

    is_featured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: "Whether banner is featured",
    },

    sort_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: "Sort order for banner display",
    },

    clicks: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: "Number of clicks on banner",
    },

    impressions: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: "Number of banner impressions",
    },

    ctr: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0.0,
      comment: "Click-through rate",
    },

    target_audience: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Target audience for banner",
    },

    display_conditions: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: "Conditions for banner display",
    },

    meta_title: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: "Meta title for SEO",
    },

    meta_description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: "Meta description for SEO",
    },

    meta_keywords: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: "Meta keywords for SEO",
    },

    seller_id: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: "Seller ID (optional)",
    },

    store_id: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: "Store ID (optional)",
    },
  },
  {
    tableName: "banners",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

module.exports = Banner;
