const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database"); 

const RecentSearch = sequelize.define(
  "RecentSearch",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    searchTerm: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
  },
  {
    tableName: "recent_searches",
    timestamps: true,
    updatedAt: "searchedAt",
    underscored: true,
    uniqueKeys: {
      user_search_unique: {
        fields: ["user_id", "search_term"],
      },
    },
  }
);


module.exports = RecentSearch;