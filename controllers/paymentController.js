const PaymentService = require("../services/paymentService");
const { AppError } = require("../middleware/errorHandler");

// A simple helper function to catch errors in async functions
const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

exports.createRazorpayOrder = catchAsync(async (req, res, next) => {
  const { orderId } = req.params;

  if (!orderId) {
    return next(
      new AppError("Order ID is required to create a Razorpay order", 400)
    );
  }

  // Call the service function to handle the business logic
  const razorpayOrderDetails = await PaymentService.createRazorpayOrder(
    orderId,
    req.user
  );

  res.status(200).json(razorpayOrderDetails);
});

exports.createWalletTopUpOrder = catchAsync(async (req, res, next) => {
  const { amount } = req.body;
  const user = req.user; // The authenticated vendor

  if (!amount || parseFloat(amount) <= 0) {
    return next(new AppError("A valid amount is required", 400));
  }

  // Call the service function to handle the business logic
  const razorpayOrderDetails = await PaymentService.createWalletTopUpOrder(
    parseFloat(amount),
    user
  );
  console.log("Razorpay Wallet Top-Up Order Details:", razorpayOrderDetails);
  res.status(200).json(razorpayOrderDetails);
});

exports.verifyRazorpayPayment = catchAsync(async (req, res, next) => {
  // ✅ --- THIS IS THE FIX ---
  // The service layer expects all these fields distinctly.
  // We pass all fields from the client's request body directly.
  const body = {
    razorpay_order_id: req.body.razorpay_order_id,
    razorpay_payment_id: req.body.razorpay_payment_id,
    razorpay_signature: req.body.razorpay_signature,
    verificationType: req.body.verificationType,
    orderId: req.body.orderId, // This is the *database* orderId (for customer orders)
  };

  const result = await PaymentService.verifyRazorpayPayment(body);

  console.log("Razorpay Payment Verification Result:", result);
  res.status(200).json(result);
});

exports.getRazorpayKey = (req, res) => {
  const razorpayKey = process.env.RAZORPAY_KEY_ID;

  if (!razorpayKey) {
    return res.status(500).json({
      success: false,
      message: "Razorpay key is not configured on the server",
    });
  }

  res.status(200).json({ key: razorpayKey });
};