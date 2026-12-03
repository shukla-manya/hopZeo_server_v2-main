const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Review = sequelize.define('Review', {
  id: {
    type: DataTypes.CHAR(36),
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.CHAR(36),
    allowNull: false,
    references: { model: 'products', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  customerId: {
    type: DataTypes.CHAR(36),
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  orderId: {
    type: DataTypes.STRING(36), 
    allowNull: true,
    references: { model: 'orders', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
  },
  rating: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 1, max: 5 }
  },
  title: DataTypes.STRING(255),
  comment: DataTypes.TEXT,
  isVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
  isApproved: { type: DataTypes.BOOLEAN, defaultValue: false },
  helpfulCount: { type: DataTypes.INTEGER, defaultValue: 0 },
  reviewedAt: DataTypes.DATE,
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
}, {
  tableName: 'reviews',
  timestamps: true,
  charset: 'utf8mb4',
  collate: 'utf8mb4_general_ci'
});

module.exports = Review;
