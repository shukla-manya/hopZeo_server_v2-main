const express = require("express");
const router = express.Router();
const controller = require("../controllers/productGroupController");
const { authenticate } = require("../middleware/auth");

router.get("/", controller.getGroups);
router.post("/create", authenticate, controller.createGroup);
router.post("/add-to-existing", controller.addProductsToExistingGroup);

module.exports = router;
