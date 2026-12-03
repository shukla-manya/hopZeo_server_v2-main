// models/PromotionalBanner.js

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const config = require("../config/app"); // Ensure you have an app config for BASE_URL

const PromotionalBanner = sequelize.define(
    "PromotionalBanner",
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        title: {
            type: DataTypes.STRING(255),
            allowNull: false,
            comment: "Text displayed on the banner (e.g., 'Dive Into...')",
        },
        image: {
            type: DataTypes.STRING(500),
            allowNull: false,
            comment: "Image path relative to uploads/promotional_banners",
            // This getter automatically constructs the full image URL when you retrieve a banner
            get() {
                const rawValue = this.getDataValue('image');
                if (!rawValue) return null;
                // Use the configured base URL from your app config
                return `${config.BASE_URL}/uploads/promotional_banners/${rawValue}`;
            }
        },
        button_text: {
            type: DataTypes.STRING(100),
            allowNull: true,
            comment: "Text for the call-to-action button (e.g., 'BUY NOW')",
        },
        link_url: {
            type: DataTypes.STRING(500),
            allowNull: false,
            comment: "Destination URL when the banner is clicked",
        },
        is_active: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: "Whether the banner is currently active",
        },
        sort_order: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: "Display order (lower numbers show first)",
        },
    },
    {
        tableName: "promotional_banners",
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at",
        underscored: true,
        indexes: [
            { fields: ["is_active"] },
            { fields: ["sort_order"] },
        ],
    }
);

module.exports = PromotionalBanner;