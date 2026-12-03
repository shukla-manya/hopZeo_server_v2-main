// routes/hsnRoutes.js

const express = require('express');
const router = express.Router();
const hsnController = require('../controllers/hsnController'); 
const productController = require('../controllers/productController'); // उत्पादों को HSN द्वारा फ़ेच करने के लिए

// HSN Code Master List प्राप्त करें (Product Form Dropdown के लिए)
// GET /api/hsn
router.get('/', hsnController.getAllHsnCodes);

// नया HSN Code Master में जोड़ें (Admin Panel के लिए)
// POST /api/hsn
router.post('/', hsnController.addHsnCode);

// HSN Code के आधार पर Products की सूची प्राप्त करें (ProductController से)
// GET /api/hsn/:hsn_code
router.get('/:hsn_code', productController.getProductsByHsn); 

module.exports = router;