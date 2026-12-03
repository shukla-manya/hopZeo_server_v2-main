const { Order } = require('../models/associations');
const { AppError } = require('../middleware/errorHandler');

class TrackingService {
  /**
   * Track an order by its ID.
   * @param {string} orderId - The ID of the order to track.
   * @param {string} userId - The ID of the user requesting the tracking information.
   * @returns {Promise<object|null>} - The tracking information or null if not found.
   */
  async trackOrder(orderId, userId) {

    const order = await Order.findOne({
      where: { id: orderId, customerId: userId },
    });

    if (!order) {
      // If no order is found, we return null as before.
      return null;
    }

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      estimatedDelivery: order.estimatedDelivery,
      actualDelivery: order.actualDelivery,

      trackingNumber: order.tracking_number,

      carrier: order.shipping_method,
    };
  }
}

module.exports = new TrackingService();