const axios = require("axios");
const Product = require("../models/Product");

// METRO + SPECIAL ZONES
const METRO_CITIES = [
  "Delhi",
  "New Delhi",
  "Mumbai",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Ahmedabad",
];

const SPECIAL_STATES = [
  "Assam",
  "Meghalaya",
  "Nagaland",
  "Manipur",
  "Mizoram",
  "Arunachal Pradesh",
  "Tripura",
  "Jammu & Kashmir",
  "Ladakh",
];

// ------------------------------------------------
// GET CITY + STATE FROM PINCODE
// ------------------------------------------------
async function getCityStateFromPincode(pincode) {
  console.log("🔍 Fetching city/state for pincode:", pincode);

  if (!pincode) {
    console.log("❌ No pincode provided");
    return { city: null, state: null };
  }

  try {
    const res = await axios.get(
      `https://api.postalpincode.in/pincode/${pincode}`
    );

    console.log("📮 Pincode API Response:", res.data);

    if (
      res.data &&
      res.data[0] &&
      res.data[0].Status === "Success" &&
      res.data[0].PostOffice &&
      res.data[0].PostOffice[0]
    ) {
      const info = {
        city: res.data[0].PostOffice[0].District,
        state: res.data[0].PostOffice[0].State,
      };

      console.log("📍 Resolved City/State:", info);
      return info;
    }
  } catch (err) {
    console.error("❌ Pincode lookup failed:", err.message);
  }

  console.log("⚠️ Fallback: Could not resolve city/state");
  return { city: null, state: null };
}

// ------------------------------------------------
// WEIGHT SLAB
// ------------------------------------------------
function getWeightSlab(weight) {
  console.log("⚖️ Determining slab for weight:", weight);

  if (weight <= 0.5) return "500gms";
  if (weight <= 1) return "1kg";
  if (weight <= 2) return "2kg";
  if (weight <= 3) return "3kg";
  if (weight <= 4) return "4kg";
  if (weight <= 5) return "5kg";
  return ">5kg";
}

// ------------------------------------------------
// ZONE RESOLUTION
// ------------------------------------------------
function resolveZone(pickupCity, pickupState, deliveryCity, deliveryState) {
  console.log("🌍 Pickup:", pickupCity, pickupState);
  console.log("🚚 Delivery:", deliveryCity, deliveryState);

  pickupCity = pickupCity?.trim();
  deliveryCity = deliveryCity?.trim();
  pickupState = pickupState?.trim();
  deliveryState = deliveryState?.trim();

  if (!pickupCity || !deliveryCity) {
    console.log("⚠️ Missing city → Returning Rest-of-india");
    return "Rest-of-india";
  }

  if (pickupCity.toLowerCase() === deliveryCity.toLowerCase()) {
    console.log("🏙 Zone: Intra-City");
    return "Intra-City";
  }

  if (pickupState?.toLowerCase() === deliveryState?.toLowerCase()) {
    console.log("🛣 Zone: Intra-State");
    return "Intra-State";
  }

  if (
    METRO_CITIES.includes(pickupCity) &&
    METRO_CITIES.includes(deliveryCity)
  ) {
    console.log("🏬 Zone: Metro-Metro");
    return "Metro-Metro";
  }

  if (SPECIAL_STATES.includes(deliveryState)) {
    console.log("⛰ Zone: Special Zones");
    return "Special-Zones";
  }

  console.log("📦 Zone: Rest-of-india");
  return "Rest-of-india";
}

// ------------------------------------------------
// MAIN CALCULATOR
// ------------------------------------------------
async function calculateDeliveryAmount(order, store, shippingAddress) {
  console.log("==============================================");
  console.log("🚀 Starting Delivery Amount Calculation");
  console.log("==============================================");

  let actualWeight = 0;
  let volumetricWeight = 0;

  console.log(
    "🛒 Order Items:",
    order.items.map((i) => i.productId)
  );

  for (const item of order.items) {
    const product = await Product.findByPk(item.productId);

    console.log("📦 Product Found:", product?.id);

    if (!product) {
      console.log("❌ Product missing for item:", item.productId);
      continue;
    }

    const qty = item.quantity || 1;

    console.log("🧱 Product Packaging:", {
      length: product.packaging_length,
      breadth: product.packaging_breadth,
      height: product.packaging_height,
      weight: product.packaging_weight,
    });

    // Actual weight (kg)
    const pWeight = Number(product.packaging_weight || 0);
    actualWeight += pWeight * qty;

    // Volumetric weight
    // Use minimum 1 cm if missing or zero
    const L =
      Number(product.packaging_length) > 0
        ? Number(product.packaging_length)
        : 1;
    const B =
      Number(product.packaging_breadth) > 0
        ? Number(product.packaging_breadth)
        : 1;
    const H =
      Number(product.packaging_height) > 0
        ? Number(product.packaging_height)
        : 1;

    const vol = ((L * B * H) / 5000) * qty;
    volumetricWeight += vol;

    console.log("📐 Volumetric:", vol, "kg");
  }

  console.log("⚖️ Actual Weight:", actualWeight);
  console.log("📦 Total Volumetric Weight:", volumetricWeight);

  const chargeableWeight = Math.max(actualWeight, volumetricWeight);
  console.log("💪 Chargeable Weight:", chargeableWeight);

  // ⭐ DYNAMIC PICKUP CITY/STATE
  const pickupPin = store.postal_code || store.pincode;
  console.log("🏭 Store Pincode:", pickupPin);

  const pickupInfo = await getCityStateFromPincode(pickupPin);

  // ⭐ DYNAMIC DELIVERY CITY/STATE
  const deliveryPin = shippingAddress.postalCode || shippingAddress.pincode;
  console.log("🏠 Delivery Pincode:", deliveryPin);

  const deliveryInfo = await getCityStateFromPincode(deliveryPin);

  // ZONE RESOLUTION
  const zoneName = resolveZone(
    pickupInfo.city,
    pickupInfo.state,
    deliveryInfo.city,
    deliveryInfo.state
  );

  console.log("🧭 Final Zone:", zoneName);

  // FETCH RATES
  console.log("🔗 Fetching courier rates...");

  const courierResponse = await axios.get(
    `https://shopzeo.in/api/admin/courier/courier_rates?courier_id=2`
  );

  console.log(
    "📦 Courier Zones from API:",
    courierResponse.data.zones,
    courierResponse.data?.weights
  );

  const { zones, weights } = courierResponse.data;

  const zoneIndex = zones.indexOf(zoneName);
  console.log("📍 Zone Index:", zoneIndex);

  if (zoneIndex === -1) {
    console.log("❌ Zone not found → returning 0");
    return 0;
  }

  const slab = getWeightSlab(chargeableWeight);
  console.log("🏷 Weight Slab:", slab);

  const slabData = weights.find((w) => w.label === slab);

  console.log("🔍 Slab Data Found:", slabData);

  if (!slabData) {
    console.log("❌ Slab not found");
    return 0;
  }

  const priceRow = slabData.rates[zoneIndex];
  let finalPrice = Number(priceRow.seller_price || 0);
  console.log("💸 Base Delivery Price (Seller Price):", finalPrice);

  // ------------------------------------------------
  // COD Charges Logic (New: 35 + GST 18%)
  // ------------------------------------------------
  if (order.paymentMethod?.toLowerCase() === "cod") {
    console.log("💰 COD Order: Applying COD Charges");

    const codFixed = 35; // ₹35 fixed
    const baseAfterCOD = finalPrice + codFixed; // add 35 first

    console.log("💸 Seller Price:", finalPrice);
    console.log("💸 After adding COD base (35):", baseAfterCOD);

    // Apply 18% GST on the new base price
    const gstAmount = baseAfterCOD * 0.18;

    console.log("💸 GST @18% on base:", gstAmount);

    finalPrice = baseAfterCOD + gstAmount;

    console.log("💰 Final Price After COD + GST:", finalPrice);
  } else {
    console.log("💳 Prepaid Order: No COD charges applied");
  }

  console.log("==============================================");
  return finalPrice;
}

module.exports = {
  calculateDeliveryAmount,
};
