const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const HsnGstRate = sequelize.define('HsnGstRate', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  hsn_code: {
    type: DataTypes.STRING(20),
    allowNull: false,
    unique: true,
  },
  gst_rate: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
  },
  description: {
    type: DataTypes.STRING(500),
    allowNull: true,
  }
}, {
  tableName: 'hsn_gst_rates',
  timestamps: false
});

module.exports = HsnGstRate;