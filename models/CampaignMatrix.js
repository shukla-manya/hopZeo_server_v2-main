// models/CampaignMetric.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const Campaign = require("./Campaign");

const CampaignMetric = sequelize.define(
  "CampaignMetric",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    campaign_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "campaigns",
        key: "id",
      },
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    impressions: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    clicks: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    spend: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0.0,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "campaign_metrics",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

// Define relation
// CampaignMetric.belongsTo(Campaign, {
//   foreignKey: "campaign_id",
//   as: "campaign",
// });

// Campaign.hasMany(CampaignMetric, {
//   foreignKey: "campaign_id",
//   as: "metrics",
// });

module.exports = CampaignMetric;
