// utils/allocateCampaignBids.js
const { Campaign, AdminCampaign } = require("../models");
const { Op } = require("sequelize");

exports.allocateCampaignBids = async (admin_campaign_id) => {
  try {
    const adminCampaign = await AdminCampaign.findByPk(admin_campaign_id);
    if (!adminCampaign) return;

    const ad_limit = adminCampaign.ad_limit || 0;

    // Fetch all seller campaigns active in current period
    const campaigns = await Campaign.findAll({
      where: {
        admin_campaign_id,
        startDate: { [Op.lte]: new Date() },
        endDate: { [Op.gte]: new Date() },
      },
      order: [["maxBid", "DESC"]],
    });

    // Split top and others
    const activeCampaigns = campaigns.slice(0, ad_limit);
    const inactiveCampaigns = campaigns.slice(ad_limit);

    // Activate top ones
    await Campaign.update(
      { is_active: 1 },
      { where: { id: activeCampaigns.map((c) => c.id) } }
    );

    // Deactivate rest
    await Campaign.update(
      { is_active: 0 },
      { where: { id: inactiveCampaigns.map((c) => c.id) } }
    );

    console.log(
      `✅ Allocation done for Admin Campaign ${admin_campaign_id}. Active: ${activeCampaigns.length}`
    );
  } catch (err) {
    console.error("❌ Error in allocation:", err);
  }
};
