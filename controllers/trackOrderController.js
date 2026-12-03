const db = require('../models');
const { AppError } = require('../middleware/errorHandler');

const catchAsync = fn => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

// Track an order
exports.trackOrder = catchAsync(async (req, res, next) => {
  const { orderId } = req.params;
  if (!req.user || !req.user.id) {
    return next(new AppError('Authentication is required. Please log in.', 401));
  }

  const order = await db.Order.findOne({
    where: {
      orderNumber: orderId,
      customerId: req.user.id
    },

    include: [{
      model: db.OrderItem,
      as: 'items',
      include: [{
        model: db.Product,
        as: 'product',
        attributes: ['name', 'image_1']
      }]
    }]
  });

  if (!order) {
    return next(new AppError('Order not found or you do not have permission to view it.', 404));
  }
  res.status(200).json({
    success: true,
    data: order,
  });
});