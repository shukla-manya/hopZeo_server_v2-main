// routes/payments.js
const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticateToken } = require('../middleware/userAuth.js');
const {
  createRazorpayOrderValidator,
  // verifyRazorpayPaymentValidator, // <-- We are removing this validator's use
  //  ADD A VALIDATOR FOR WALLET TOP-UP
  // createWalletOrderValidator, 
} = require('../validators/paymentValidator');
const { validationResult } = require('express-validator');

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Protect all payment routes
router.use(authenticateToken);

// Get Razorpay Key
router.get('/get-key', paymentController.getRazorpayKey);

// --- Customer Order Routes (Existing) ---
router.post(
  '/create-order/:orderId',
  createRazorpayOrderValidator,
  handleValidationErrors,
  paymentController.createRazorpayOrder
);

router.post(
  '/create-wallet-order',
  paymentController.createWalletTopUpOrder
);

// Verify Razorpay Payment
router.post(
  '/verify-payment',
  //  Validator removed. 
  // The service layer (paymentService.js) already handles
  // all necessary validation for both 'wallet' and 'order' types.
  handleValidationErrors,
  paymentController.verifyRazorpayPayment
);

module.exports = router;