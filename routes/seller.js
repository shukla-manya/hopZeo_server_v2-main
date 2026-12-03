const express = require("express");
const router = express.Router();
const { getAllSellers } = require("../controllers/sellerController");

router.get("/", getAllSellers);

module.exports = router;
