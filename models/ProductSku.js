// models/ProductSku.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database"); // adjust path if needed
const Product = require("./Product");
const ProductMedia = require("./ProductMedia");
const Store = require("./Store");
const Category = require("./Category");
const Size = require("./Size");
const Colour = require("./Colour");

const ProductSku = sequelize.define(
  "ProductSku",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    product_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    sku_code: {
      type: DataTypes.STRING(100),
      field: "sku_code",
      allowNull: true,
    },
    size_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    selling_price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    cost_price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    mrp_price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    length: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    breadth: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    height: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    weight: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    volume: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    colour: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: "product_skus",
    timestamps: false,
  }
);
Product.hasMany(ProductSku, { as: "skus", foreignKey: "product_id" });
ProductSku.belongsTo(Product, { foreignKey: "product_id", as: "product" });
ProductSku.belongsTo(Size, { foreignKey: "size_id", as: "size" });
ProductSku.belongsTo(Colour, { foreignKey: "colour", as: "colourDetails" });

// Product.hasMany(ProductMedia, { as: "productMedia", foreignKey: "product_id" });

// No direct association to Category or Store here

module.exports = ProductSku;
