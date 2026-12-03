// models/CampaignEvent.js
const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const Campaign = require("./Campaign");

const CampaignEvent = sequelize.define(
  "CampaignEvent",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    campaign_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "campaigns",
        key: "id",
      },
    },
    event_type: {
      type: DataTypes.ENUM("impression", "click"),
      allowNull: false,
    },
    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "campaign_events",
    timestamps: false, // we already have created_at
  }
);

// Define relation
CampaignEvent.belongsTo(Campaign, {
  foreignKey: "campaign_id",
  as: "campaign",
});

Campaign.hasMany(CampaignEvent, {
  foreignKey: "campaign_id",
  as: "events",
});

module.exports = CampaignEvent;
