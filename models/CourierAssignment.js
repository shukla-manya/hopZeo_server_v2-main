const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const CourierAssignment = sequelize.define(
  "CourierAssignment",
  {
    id: {
      type: DataTypes.STRING(36), // MUST MATCH VARCHAR(36)
      primaryKey: true,
      allowNull: false,
      defaultValue: DataTypes.UUIDV4,
    },

    orderId: {
      type: DataTypes.STRING(36), // MUST MATCH VARCHAR(36)
      allowNull: false,
      field: "orderId",
    },

    shipmentId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: "shipmentId",
    },

    courierCompanyId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: "courierCompanyId",
    },

    courierName: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "courierName",
    },

    awbCode: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "awbCode",
    },

    appliedWeight: {
      type: DataTypes.FLOAT,
      allowNull: true,
      field: "appliedWeight",
    },
    assignmentStatus: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "pending", // pending | assigned | failed
      field: "assignment_status",
    },

    assignedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "assignedAt",
    },
    shiprocketOrderId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "shiprocket_order_id",
    },

    shiprocketShipmentId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "shiprocket_shipment_id",
    },
    pickupStatus: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "not_scheduled",
      field: "pickup_status",
    },

    pickupDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      field: "pickup_date",
    },

    pickupRequestedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "pickup_requested_at",
    },

    pickupResponse: {
      type: DataTypes.JSON,
      allowNull: true,
      field: "pickup_response",
    },
  },
  {
    tableName: "courier_assignments",
    timestamps: true, // match your SQL
    createdAt: "createdAt",
    updatedAt: "updatedAt",
    underscored: false,
    indexes: [{ fields: ["orderId"] }],
  }
);

CourierAssignment.associate = (models) => {
  CourierAssignment.belongsTo(models.Order, {
    foreignKey: "orderId",
    as: "order",
    onDelete: "CASCADE",
  });
};

module.exports = CourierAssignment;
