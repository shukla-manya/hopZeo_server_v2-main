// routes/visualSearch.js 
const express = require('express');
const router = express.Router();
const visualCompareController = require('../controllers/visualCompareController'); 
const multer = require('multer');
const { authenticateToken } = require('../middleware/userAuth');

const upload = multer({ dest: 'uploads/temp' });
router.post('/compare', authenticateToken, upload.single('image'), (req, res) => {
});
router.post('/compare-from-page', authenticateToken, visualCompareController.compareFromProductPage);

module.exports = router;