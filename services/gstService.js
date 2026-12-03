const axios = require('axios');

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

/**
 * Calculates GST amount and total price for a product object,
 * assuming the selling_price already includes GST.
 */
function calculateGstForProduct(product) {
  const productObject = product.get ? product.get({ plain: true }) : product;

  // Defaults
  productObject.gst_amount = "0.00";
  productObject.price_before_tax = productObject.selling_price || "0.00";
  productObject.total_price_inc_gst = productObject.selling_price || "0.00";

  const sellingPrice = parseFloat(productObject.selling_price);
  const gstRate = parseFloat(productObject.gst_percentage);

  if (!isNaN(sellingPrice) && !isNaN(gstRate) && gstRate > 0) {
    // Calculate the base price (price before tax)
    const priceBeforeTax = sellingPrice / (1 + (gstRate / 100));
    
    // Calculate the GST amount
    const gstAmount = sellingPrice - priceBeforeTax;

    productObject.gst_amount = gstAmount.toFixed(2);
    productObject.price_before_tax = priceBeforeTax.toFixed(2);
    productObject.total_price_inc_gst = sellingPrice.toFixed(2);
  }
  
  return productObject;
}


/**
 * Verifies a GSTIN using the Razorpay API.
 */
async function verifyGstinDetails(gstin) {
  try {
    if (!gstin) {
      throw new Error("GSTIN is required.");
    }
    const url = `https://api.razorpay.com/v1/gstin/${gstin}`;
    const response = await axios.get(url, {
      auth: {
        username: RAZORPAY_KEY_ID,
        password: RAZORPAY_KEY_SECRET
      }
    });
    return response.data;
  } catch (error) {
    // ** FINAL FIX: This error handler is now much more robust **
    if (error.response && error.response.data) {
      // Look for a specific error description first
      if (error.response.data.error && error.response.data.error.description) {
        console.error(`Razorpay API Error:`, error.response.data.error.description);
        throw new Error(error.response.data.error.description);
      }
      // If not found, look for any other error message
      const errorMessage = JSON.stringify(error.response.data);
      console.error(`Razorpay API Error (unhandled format):`, errorMessage);
      // Return a user-friendly version of the error
      throw new Error(`Invalid request. Razorpay responded with: ${errorMessage}`);
    }
    // Handle network or other request errors
    console.error("Request Error:", error.message);
    throw new Error('Could not send request to Razorpay API.');
  }
}

module.exports = {
  calculateGstForProduct,
  verifyGstinDetails,
};