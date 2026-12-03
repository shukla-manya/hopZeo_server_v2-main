const express = require("express");
const router = express.Router();
const colorController = require("../controllers/colourController");

router.get("/", colorController.getColours);
router.get("/:id", colorController.getColorById);
router.post("/", colorController.createColor);
router.put("/:id", colorController.updateColor);
router.delete("/:id", colorController.deleteColor);
router.patch("/:id/toggle", colorController.toggleColorStatus);

module.exports = router;
