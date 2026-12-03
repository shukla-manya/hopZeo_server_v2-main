const express = require("express");
const router = express.Router();
const CampaignController = require("../controllers/campaignAdd");
const multer = require("multer");
const upload = multer({ dest: "uploads/" });
const { uploadCampaignImage } = CampaignController;
router.post(
  "/",
  uploadCampaignImage,
  CampaignController.createCampaign
);

router.put(
  "/:id",
  uploadCampaignImage,
  CampaignController.updateCampaign
);

router.get("/", CampaignController.getCampaigns);
// Add this line before the delete route
router.get("/:id", CampaignController.getCampaignById);

router.delete("/:id", CampaignController.deleteCampaign);
router.patch("/:id/toggle", CampaignController.toggleCampaignStatus);
router.post("/:id/impression", CampaignController.addImpression);
router.post("/:id/click", CampaignController.addClick);
module.exports = router;
