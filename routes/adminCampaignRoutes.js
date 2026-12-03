const express = require("express");
const router = express.Router();
const AdminCampaignController = require("../controllers/adminCampaignController");

router.post("/", AdminCampaignController.createCampaign);
router.get("/", AdminCampaignController.getCampaigns);
router.put("/:id", AdminCampaignController.updateCampaign);
router.delete("/:id", AdminCampaignController.deleteCampaign);
router.post("/:id/allocate", AdminCampaignController.allocateAdsForCampaign);

// optional: run allocations for all admin campaigns (cron)
// router.post(
//   "/allocate-all",
//   AdminCampaignController.allocateAdsForAllCampaigns
// );
module.exports = router;
