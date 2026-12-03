// models/OrderItem.js
const { DataTypes, Sequelize } = require("sequelize");
const { sequelize } = require("../config/database");

const OrderItem = sequelize.define(
  "OrderItem",
  {
    id: {
      type: DataTypes.CHAR(36),
      defaultValue: Sequelize.UUIDV4,
      primaryKey: true,
    },
    orderId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "order_id",
      references: {
        model: "orders",
        key: "id",
      },
    },
    productId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "product_id",
      references: {
        model: "products",
        key: "id",
      },
    },
    storeId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      field: "store_id",
    },
    variantId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: "variant_id",
    },
    skuId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: "sku_id",
    },
    productName: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: "product_name",
    },
    productSku: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "productSku",
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    unitPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      field: "unit_price",
    },
    totalPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      field: "total_price",
    },
    taxAmount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      field: "taxAmount",
    },
    finalPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      field: "finalPrice",
    },
    // --- NEW FIELDS ADDED HERE ---
    cgst: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    sgst: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    igst: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    // --- END OF NEW FIELDS ---
    createdAt: {
      type: DataTypes.DATE,
      field: "created_at",
    },
    updatedAt: {
      type: DataTypes.DATE,
      field: "updated_at",
    },
  },
  {
    tableName: "order_items",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

// Associations will be set up in models/associations.js to avoid circular dependencies

module.exports = OrderItem;
