const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const AdminCampaign = sequelize.define(
  "AdminCampaign",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    ad_limit: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 10, // default value if not provided
      validate: {
        min: 1,
      },
    },
  },
  {
    tableName: "admin_campaigns",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

module.exports = AdminCampaign;
