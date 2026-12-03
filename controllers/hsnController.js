// controllers/hsnController.js

const { HsnGstRate } = require('../models');

// Saare HSN codes ki list fetch karega (product add/edit form ke liye)
exports.getAllHsnCodes = async (req, res) => {
  try {
    const hsnCodes = await HsnGstRate.findAll({
      order: [['hsn_code', 'ASC']],
    });
    res.status(200).json({
      success: true,
      message: 'HSN codes retrieved successfully.',
      data: hsnCodes,
    });
  } catch (error) {
    console.error('Error fetching HSN codes:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch HSN codes.' });
  }
};

// Ek naya HSN code database mein add karega
exports.addHsnCode = async (req, res) => {
  try {
    const { hsn_code, description, gst_rate } = req.body;

    if (!hsn_code || !gst_rate) {
      return res.status(400).json({ success: false, message: 'hsn_code and gst_rate are required.' });
    }

    const [hsnRecord, created] = await HsnGstRate.findOrCreate({
      where: { hsn_code },
      defaults: { hsn_code, description, gst_rate },
    });

    if (!created) {
      return res.status(409).json({ success: false, message: 'This HSN code already exists.' });
    }

    res.status(201).json({
      success: true,
      message: 'HSN code added successfully.',
      data: hsnRecord,
    });
  } catch (error) {
    console.error('Error adding HSN code:', error);
    res.status(500).json({ success: false, message: 'Failed to add HSN code.' });
  }
};