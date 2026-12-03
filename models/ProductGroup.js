const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const ProductGroup = sequelize.define(
  "ProductGroup",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    store_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
  },
  {
    tableName: "product_groups",
    timestamps: true,
    underscored: true,
  }
);

ProductGroup.associate = (models) => {
  ProductGroup.belongsTo(models.Store, {
    foreignKey: "store_id",
    as: "store",
  });

  ProductGroup.belongsToMany(models.Product, {
    through: models.ProductGroupItem,
    foreignKey: "group_id",
    otherKey: "product_id",
    as: "products",
  });
};

module.exports = ProductGroup;
