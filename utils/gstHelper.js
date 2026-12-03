// utils/gstHelper.js
const axios = require('axios');

// This is now an async function because it makes a network request
async function getStateFromPin(pin) {
  try {
    const response = await axios.get(`https://api.postalpincode.in/pincode/${pin}`);
    const data = response.data[0];

    // The API returns "Success" if the pincode is found
    if (data && data.Status === 'Success') {
      return data.PostOffice[0].State;
    }
    return null; // Return null if the pincode is not valid
  } catch (error) {
    console.error(`Error fetching pincode data for ${pin}:`, error.message);
    return null; // Return null in case of a network or other error
  }
}

// This function must also be async now
async function calculateGST(productPrice, gstRate, buyerPin, sellerPin) {
  // We use 'await' because getStateFromPin is now async
  const buyerState = await getStateFromPin(buyerPin);
  const sellerState = await getStateFromPin(sellerPin);

  if (!buyerState || !sellerState) {
    throw new Error(`Could not determine state from PIN codes. Buyer: ${buyerPin}, Seller: ${sellerPin}`);
  }

  const gstAmount = (productPrice * gstRate) / 100;
  let cgst = 0, sgst = 0, igst = 0;

  if (buyerState === sellerState) {
    cgst = parseFloat((gstAmount / 2).toFixed(2));
    sgst = parseFloat((gstAmount / 2).toFixed(2));
  } else {
    igst = parseFloat(gstAmount.toFixed(2));
  }

  return { cgst, sgst, igst, gstAmount: parseFloat(gstAmount.toFixed(2)) };
}

module.exports = { calculateGST };