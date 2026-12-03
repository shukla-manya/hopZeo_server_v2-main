// routes/adminLocationRoutes.js
const express = require("express");
const router = express.Router();
const controller = require("../controllers/adminLocationController");

// States
router.get("/states", controller.listStates);
router.post("/states", controller.createState);
router.put("/states/:id", controller.updateState);
router.delete("/states/:id", controller.deleteState);

// Cities
router.get("/cities", controller.listCities);
router.post("/cities", controller.createCity);
router.put("/cities/:id", controller.updateCity);
router.delete("/cities/:id", controller.deleteCity);

// Pincodes
router.get("/pincodes", controller.listPincodes);
router.post("/pincodes", controller.createPincode);
router.put("/pincodes/:id", controller.updatePincode);
router.delete("/pincodes/:id", controller.deletePincode);

module.exports = router;
