// routes/shippingRoutes.js
const express = require("express");
const router = express.Router();
const c = require("../controllers/shippingController");

// Courier Companies
router.get("/company", c.listCompanies);
router.post("/company", c.createCompany);
router.put("/company/:id", c.updateCompany);
router.delete("/company/:id", c.deleteCompany);

// Zones
router.get("/zones", c.listZones);
router.post("/zones", c.createZone);
router.put("/zones/:id", c.updateZone);
router.delete("/zones/:id", c.deleteZone);

// Rates (grouped)
router.get("/rates", c.listRates);
router.post("/rates", c.createRate);
router.put("/rates", c.updateRate); // note: no :id – grouped update
router.delete("/rates/:id", c.deleteRate);

// Seller courier list
router.get("/couriers", c.listCouriers);
router.get("/courier_rates", c.getRates);

module.exports = router;
