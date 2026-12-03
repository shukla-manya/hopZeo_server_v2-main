const Bank = require("../models/Bank");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Ensure uploads folder exists
const kycDir = "uploads/kyc";
if (!fs.existsSync(kycDir)) {
  fs.mkdirSync(kycDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, kycDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname)
    );
  },
});

// Multer middleware
exports.uploadKyc = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files allowed"), false);
  },
}).fields([
  { name: "gst_url", maxCount: 1 },
  { name: "pan_url", maxCount: 1 },
  { name: "canceled_check_url", maxCount: 1 },
]);

// Create or Update Bank + KYC URLs
exports.saveBankDetails = async (req, res) => {
  const {
    store_id,
    bank_name,
    account_holder_name,
    beneficiary_name,
    account_type,
    bank_account_number,
    ifsc_code,
  } = req.body;

  try {
    // Handle uploaded file paths
    const gst_url =
      req.files?.gst_url?.[0]?.path?.replace(/\\/g, "/") ||
      req.body.gst_url ||
      null;
    const pan_url =
      req.files?.pan_url?.[0]?.path?.replace(/\\/g, "/") ||
      req.body.pan_url ||
      null;
    const canceled_check_url =
      req.files?.canceled_check_url?.[0]?.path?.replace(/\\/g, "/") ||
      req.body.canceled_check_url ||
      null;

    // Find existing record
    let bank = await Bank.findOne({ where: { store_id } });

    if (bank) {
      // Update existing record
      await bank.update({
        bank_name,
        account_holder_name,
        beneficiary_name,
        account_type,
        bank_account_number,
        ifsc_code,
        gst_url,
        pan_url,
        canceled_check_url,
      });
    } else {
      // Create new record
      await Bank.create({
        store_id,
        bank_name,
        account_holder_name,
        beneficiary_name,
        account_type,
        bank_account_number,
        ifsc_code,
        gst_url,
        pan_url,
        canceled_check_url,
      });
    }

    res.json({
      success: true,
      message: "Bank & KYC details saved successfully",
    });
  } catch (err) {
    console.error("Bank save error:", err);
    res.status(500).json({ success: false, message: err });
  }
};

// Get Bank Details by Store ID
exports.getBankDetailsByStore = async (req, res) => {
  const { store_id } = req.params;

  try {
    const bank = await Bank.findOne({ where: { store_id } });
    if (!bank)
      return res
        .status(404)
        .json({ success: false, message: "Bank details not found" });

    res.json({ success: true, data: bank });
  } catch (err) {
    console.error("Fetch bank error:", err);
    res
      .status(500)
      .json({ success: false, message: "Error fetching bank details" });
  }
};
// Delete Bank Details by Store ID
exports.deleteBankDetailsByStore = async (req, res) => {
  const { store_id } = req.params;

  try {
    const bank = await Bank.findOne({ where: { store_id } });
    if (!bank)
      return res
        .status(404)
        .json({ success: false, message: "Bank details not found" });

    await bank.destroy();

    res.json({
      success: true,
      message: "Bank details deleted successfully",
    });
  } catch (err) {
    console.error("Delete bank error:", err);
    res
      .status(500)
      .json({ success: false, message: "Error deleting bank details" });
  }
};
