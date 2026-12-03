// services/paymentService.js
const Razorpay = require('razorpay');
const crypto = require('crypto');
const { Order, Payment, WalletTransaction, CampaignWallet } = require('../models');
const { AppError } = require('../middleware/errorHandler');

class PaymentService {
  constructor() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      console.error('Razorpay API keys are not set in the environment variables.');
      throw new Error('Razorpay API keys are not configured.');
    }

    this.instance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }

  /**
   * Creates a Razorpay order for a customer order
   */
  async createRazorpayOrder(orderId, user) {
    const order = await Order.findByPk(orderId);
    if (!order) throw new AppError('Order not found', 404);
    if (order.customerId.toString() !== user.id.toString())
      throw new AppError('Access denied. You do not own this order.', 403);
    if (order.paymentStatus !== 'pending')
      throw new AppError('Order has already been paid or is not pending', 400);
    if (!order.totalAmount || order.totalAmount <= 0)
      throw new AppError('Order amount must be positive', 400);

    try {
      const razorpayOrder = await this.instance.orders.create({
        amount: Math.round(order.totalAmount * 100),
        currency: order.currency || 'INR',
        receipt: order.orderNumber,
        notes: {
          databaseOrderId: order.id,
          transactionType: 'order_payment',
        },
      });

      console.log('Razorpay order created successfully:', razorpayOrder.id);

      await order.update({
        paymentGateway: 'razorpay',
        gatewayTransactionId: razorpayOrder.id, // Store Razorpay Order ID
      });

      return {
        success: true,
        message: 'Razorpay order created successfully',
        data: {
          razorpayOrderId: razorpayOrder.id,
          currency: razorpayOrder.currency,
          amount: razorpayOrder.amount,
          orderId: order.id,
          userEmail: user.email,
        },
      };
    } catch (error) {
      if (error.error && error.error.description) {
        console.error('Razorpay API Error:', error.error.description);
        throw new AppError(error.error.description, error.statusCode || 400);
      }
      console.error('Razorpay order creation failed:', error.message);
      throw new AppError('Failed to create Razorpay order', 500);
    }
  }

  /**
   * Creates a Razorpay order for wallet top-up
   */
  async createWalletTopUpOrder(amount, user) {
    const t = await Order.sequelize.transaction();
    try {
      const amountInPaise = Math.round(amount * 100);

      let campaignWallet = await CampaignWallet.findOne({
        where: { vendor_id: user.id },
        transaction: t,
      });

      if (!campaignWallet) {
        campaignWallet = await CampaignWallet.create(
          {
            vendor_id: user.id,
            total_balance: 0,
            total_added: 0,
            total_spent: 0,
            running_ads: 0,
            withdrawable_balance: 0,
          },
          { transaction: t }
        );
      }

      const pendingTransaction = await WalletTransaction.create(
        {
          wallet_id: campaignWallet.id,
          vendor_id: user.id,
          transaction_type: 'credit',
          source: 'account',
          amount: amount,
          description: 'Pending wallet top-up via Razorpay',
          status: 'pending',
        },
        { transaction: t }
      );

      const razorpayOrder = await this.instance.orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `WLT_TOPUP_${pendingTransaction.id}`,
        notes: {
          transactionType: 'wallet_topup',
          walletTransactionId: pendingTransaction.id,
          vendorId: user.id,
        },
      });

      pendingTransaction.transaction_id = razorpayOrder.id;
      await pendingTransaction.save({ transaction: t });
      await t.commit();

      console.log('Razorpay order created for wallet top-up:', razorpayOrder.id);

      return {
        success: true,
        message: 'Razorpay wallet order created successfully',
        data: {
          razorpayOrderId: razorpayOrder.id,
          currency: razorpayOrder.currency,
          amount: razorpayOrder.amount,
          walletTransactionId: pendingTransaction.id,
          userEmail: user.email,
        },
      };
    } catch (error) {
      await t.rollback();
      if (error.error && error.error.description) {
        console.error('Razorpay API Error Response:', error.error.description);
        throw new AppError(error.error.description, error.statusCode || 400);
      }
      console.error('Razorpay wallet order creation failed:', error.message);
      throw new AppError('Failed to create Razorpay wallet order', 500);
    }
  }

  /**
   * Verifies Razorpay payment for both wallet top-up and customer order
   */
  async verifyRazorpayPayment(paymentData) {
    console.log('--- Payment Verification Started ---');
    console.log('Received payment data from client:', paymentData);

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId,
      verificationType = 'order',
    } = paymentData;

    try {
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
        throw new AppError('Missing required payment verification fields.', 400);

      // Verify Razorpay signature
      const generatedSignature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (generatedSignature !== razorpay_signature) {
        throw new AppError('Payment verification failed. Signature mismatch.', 400);
      }

      console.log('Razorpay signature verified successfully.');

      // Wallet Top-Up Verification Flow
      if (verificationType === 'wallet') {
        const transaction = await Order.sequelize.transaction();
        try {
          const walletTx = await WalletTransaction.findOne({
            where: { transaction_id: razorpay_order_id, status: 'pending' },
            transaction,
          });

          if (!walletTx) {
            const completedTx = await WalletTransaction.findOne({
              where: { transaction_id: razorpay_order_id, status: 'completed' },
            });
            if (completedTx) {
              console.warn(` Wallet transaction ${razorpay_order_id} already processed.`);
              return { success: true, message: 'Payment already verified.' };
            }
            throw new AppError('Wallet transaction not found or already processed.', 404);
          }

          walletTx.status = 'completed';
          walletTx.description = 'Wallet top-up via Razorpay';
          await walletTx.save({ transaction });

          const campaignWallet = await CampaignWallet.findByPk(walletTx.wallet_id, {
            transaction,
          });
          if (!campaignWallet) throw new AppError('Campaign wallet not found.', 404);

          const amountToAdd = parseFloat(walletTx.amount);
          campaignWallet.total_balance = (
            parseFloat(campaignWallet.total_balance) + amountToAdd
          ).toFixed(2);
          campaignWallet.total_added = (
            parseFloat(campaignWallet.total_added) + amountToAdd
          ).toFixed(2);
          await campaignWallet.save({ transaction });

          await transaction.commit();

          console.log(' Campaign Wallet updated successfully.');

          return {
            success: true,
            message: 'Wallet top-up verified successfully',
            data: { walletTransactionId: walletTx.id, paymentId: razorpay_payment_id },
          };
        } catch (err) {
          await transaction.rollback();
          console.error(' Wallet verification DB error:', err);
          throw new AppError('Failed to update wallet after verification.', 500);
        }
      }

      // Customer Order Payment Verification Flow
      console.log(' Handling Customer Order Payment Verification Flow');

      if (!orderId) throw new AppError('Missing orderId for order verification.', 400);
      const order = await Order.findByPk(orderId);
      if (!order) throw new AppError('Order not found in database.', 404);

      //  Allow one-time reconciliation if DB field is missing
      if (!order.gatewayTransactionId) {
        console.warn(`gatewayTransactionId missing for order ${order.id}. Assigning now.`);
        order.gatewayTransactionId = razorpay_order_id;
        await order.save();
      }

      console.log(' Expected (DB):', order.gatewayTransactionId);
      console.log(' Received (Razorpay):', razorpay_order_id);

      // If still mismatch → fail
      if (order.gatewayTransactionId !== razorpay_order_id) {
        throw new AppError(
          `Razorpay Order ID mismatch. Expected ${order.gatewayTransactionId}, got ${razorpay_order_id}`,
          400
        );
      }

      if (order.paymentStatus === 'paid') {
        console.log('Payment already verified for this order.');
        return { success: true, message: 'Payment already verified.' };
      }

      const transaction = await Order.sequelize.transaction();
      try {
        await order.update(
          {
            status: 'confirmed',
            paymentStatus: 'paid',
            paymentMethod: 'razorpay',
            paymentGateway: 'razorpay',
            // Keep payment ID separate — don't overwrite the Razorpay order ID
            gatewayTransactionPaymentId: razorpay_payment_id,
          },
          { transaction }
        );

        await Payment.create(
          {
            orderId: order.id,
            paymentNumber: `PAY-${Date.now()}-${Math.random()
              .toString(36)
              .substr(2, 6)
              .toUpperCase()}`,
            amount: order.totalAmount,
            currency: order.currency || 'INR',
            method: 'razorpay',
            status: 'completed',
            gatewayTransactionId: razorpay_order_id,
            gatewayPaymentId: razorpay_payment_id,
          },
          { transaction }
        );

        await transaction.commit();

        console.log('Order and payment verified successfully.');

        return {
          success: true,
          message: 'Payment verified successfully and order confirmed.',
          data: { orderId: order.id, paymentId: razorpay_payment_id },
        };
      } catch (err) {
        await transaction.rollback();
        console.error('DB update error during order verification:', err);
        throw new AppError('Failed to update order/payment after verification.', 500);
      }
    } catch (error) {
      console.error('Payment Verification Failed:', error.message);
      if (error instanceof AppError) throw error;
      throw new AppError('Payment verification failed.', 500);
    }
  }
}

module.exports = new PaymentService();
