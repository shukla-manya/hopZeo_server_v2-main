const { verifyGstinDetails } = require('../services/gstService');

/**
 * GSTIN verify karne wali API request ko handle karta hai.
 */
exports.verifyGstin = async (req, res) => {
  try {
    const { gstin } = req.body; // Request ki body se GSTIN lega

    if (!gstin) {
      return res.status(400).json({ success: false, message: 'GSTIN is required in the request body.' });
    }

    // Service ko call karke Razorpay se verification karwayega
    const verificationData = await verifyGstinDetails(gstin);

    res.status(200).json({
      success: true,
      message: 'GSTIN details retrieved successfully.',
      data: verificationData,
    });

  } catch (error) {
    console.error("GSTIN Verification Error:", error.message);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to verify GSTIN.',
    });
  }
};