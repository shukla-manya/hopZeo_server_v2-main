const HsnGstRate = require('../models/HsnGstRate');

/**
 * Diye gaye HSN code ke liye database se GST rate laata hai.
 */
exports.getGstRateByHsn = async (hsnCode) => {
  try {
    if (!hsnCode) return null;
    const record = await HsnGstRate.findOne({ where: { hsn_code: hsnCode } });
    return record ? parseFloat(record.gst_rate) : null;
  } catch (error) {
    console.error("Database se HSN rate laane mein error:", error);
    return null;
  }
};