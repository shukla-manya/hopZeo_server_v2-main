const cron = require("node-cron");
const { Op } = require("sequelize");
const AdminCampaign = require("../models/AdminCampaign");
const AdAllocation = require("../models/adAllocation");
const Campaign = require("../models/Campaign");

// 🕒 Runs every 30 minutes
cron.schedule("*/30 * * * *", async () => {
  console.log("🕒 Running scheduled ad rotation (every 30 mins)...");
  await rotateAdSlots();
});

async function rotateAdSlots() {
  console.log("🔄 [rotateAdSlots] Starting rotation process...");

  try {
    const adminCampaigns = await AdminCampaign.findAll();
    console.log(`📦 Found ${adminCampaigns.length} admin campaigns.`);

    for (const admin of adminCampaigns) {
      console.log(
        `\n🧩 Processing AdminCampaign "${admin.name}" (ID: ${admin.id})`
      );

      const adLimit = admin.ad_limit || 0;
      if (adLimit <= 0) {
        console.log(`⚠️  Skipping — ad_limit is 0`);
        continue;
      }

      const now = new Date();

      // Get only *valid, ongoing* campaigns (not expired)
      const sellerCampaigns = await Campaign.findAll({
        where: {
          admin_campaign_id: admin.id,
          startDate: { [Op.lte]: now },
          endDate: { [Op.gte]: now },
        },
        order: [["dailyBudget", "DESC"]],
      });

      if (!sellerCampaigns.length) {
        console.log(
          `⚠️  No active or valid campaigns found for "${admin.name}".`
        );

        // deactivate any currently active (expired) campaigns if still marked active
        await Campaign.update(
          { is_active: 0 },
          {
            where: {
              admin_campaign_id: admin.id,
              endDate: { [Op.lt]: now },
              is_active: 1,
            },
          }
        );

        await AdAllocation.update(
          { status: "paused" },
          { where: { admin_campaign_id: admin.id } }
        );

        continue;
      }

      console.log(
        `📊 Found ${sellerCampaigns.length} ongoing campaigns (sorted by dailyBudget).`
      );

      // Deactivate any expired campaigns that might still be active
      await Campaign.update(
        { is_active: 0 },
        {
          where: {
            admin_campaign_id: admin.id,
            endDate: { [Op.lt]: now },
            is_active: 1,
          },
        }
      );

      // Get indices of currently active valid campaigns
      const activeIndices = sellerCampaigns
        .map((c, i) => (c.is_active ? i : -1))
        .filter((i) => i !== -1);

      // Determine where to start next rotation
      let startIndex = 0;
      if (activeIndices.length) {
        startIndex =
          (activeIndices[activeIndices.length - 1] + 1) %
          sellerCampaigns.length;
      }

      // Select the next set of campaigns to activate based on ad_limit
      const nextActiveCampaigns = [];
      for (let i = 0; i < adLimit; i++) {
        const index = (startIndex + i) % sellerCampaigns.length;
        nextActiveCampaigns.push(sellerCampaigns[index]);
      }

      console.log(
        `➡️  Next to Activate: [${nextActiveCampaigns
          .map((c) => c.id)
          .join(", ")}]`
      );

      // 🔻 Deactivate all valid campaigns
      await Campaign.update(
        { is_active: 0 },
        { where: { admin_campaign_id: admin.id } }
      );

      // 🔺 Activate only the chosen valid campaigns
      await Campaign.update(
        { is_active: 1 },
        { where: { id: nextActiveCampaigns.map((c) => c.id) } }
      );

      // Reflect in AdAllocation
      await AdAllocation.update(
        { status: "paused" },
        { where: { admin_campaign_id: admin.id } }
      );

      await AdAllocation.update(
        { status: "active" },
        {
          where: {
            seller_campaign_id: nextActiveCampaigns.map((c) => c.id),
            admin_campaign_id: admin.id,
          },
        }
      );

      // ✅ Verify
      const verifyActive = await Campaign.findAll({
        where: { admin_campaign_id: admin.id },
        attributes: ["id", "is_active", "endDate"],
      });

      console.log(
        "🔍 Active statuses after update:",
        verifyActive.map((c) => ({
          id: c.id,
          active: c.is_active,
          expired: new Date(c.endDate) < now,
        }))
      );

      console.log(
        `🔁 Updated AdAllocation: active=[${nextActiveCampaigns.map(
          (c) => c.id
        )}], paused others.`
      );
    }

    console.log(
      "\n🎉 [rotateAdSlots] Rotation cycle completed successfully.\n"
    );
  } catch (err) {
    console.error("❌ [rotateAdSlots] Rotation error:", err);
  }
}

module.exports = rotateAdSlots;
