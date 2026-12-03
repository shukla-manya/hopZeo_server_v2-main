const AdminCampaign = require("../models/AdminCampaign");
const { Op } = require("sequelize");
const { sequelize } = require("../config/database");
const Campaign = require("../models/Campaign");
const AdAllocation = require("../models/adAllocation");
// ✅ Create campaign
exports.createCampaign = async (req, res) => {
  try {
    const { name, ad_limit } = req.body;

    // Validation
    if (!name || !name.trim())
      return res
        .status(400)
        .json({ success: false, message: "Name is required" });
    if (ad_limit === undefined || isNaN(ad_limit) || ad_limit <= 0)
      return res.status(400).json({
        success: false,
        message: "Valid ad limit is required (must be a positive number)",
      });

    const campaign = await AdminCampaign.create({
      name: name.trim(),
      ad_limit,
    });

    res.json({
      success: true,
      message: "Campaign added successfully",
      campaign,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Get campaigns (with pagination + search)
exports.getCampaigns = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;
    const offset = (page - 1) * limit;

    const where = search ? { name: { [Op.like]: `%${search}%` } } : {};

    const { count, rows } = await AdminCampaign.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [["created_at", "DESC"]],
    });

    res.json({
      success: true,
      data: rows,
      pagination: {
        totalItems: count,
        totalPages: Math.ceil(count / limit),
        currentPage: parseInt(page),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Update campaign
exports.updateCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, ad_limit } = req.body;

    // Validation
    if (!name || !name.trim())
      return res
        .status(400)
        .json({ success: false, message: "Name is required" });
    if (ad_limit === undefined || isNaN(ad_limit) || ad_limit <= 0)
      return res.status(400).json({
        success: false,
        message: "Valid ad limit is required (must be a positive number)",
      });

    const campaign = await AdminCampaign.findByPk(id);
    if (!campaign)
      return res
        .status(404)
        .json({ success: false, message: "Campaign not found" });

    campaign.name = name.trim();
    campaign.ad_limit = ad_limit;
    await campaign.save();

    res.json({
      success: true,
      message: "Campaign updated successfully",
      campaign,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ✅ Delete campaign
exports.deleteCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    await AdminCampaign.destroy({ where: { id } });
    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.allocateAdsForCampaign = async (req, res) => {
  const adminCampaignId = parseInt(req.params.id, 10);
  const allocationDate =
    req.body.allocation_date || new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  const t = await sequelize.transaction();

  try {
    // 1️⃣ Load admin campaign
    const adminCampaign = await AdminCampaign.findByPk(adminCampaignId, {
      transaction: t,
    });

    if (!adminCampaign) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Admin campaign not found" });
    }

    const adLimit = adminCampaign.ad_limit || 0;

    // 2️⃣ Reset daily budgets if needed
    await resetDailyBudgetsIfNeeded(allocationDate, t);

    // 3️⃣ Find all eligible seller campaigns
    const now = new Date();
    const sellers = await Campaign.findAll({
      where: {
        admin_campaign_id: adminCampaignId,
        startDate: { [Op.lte]: now },
        endDate: { [Op.gte]: now },
      },
      order: [
        ["dailyBudget", "DESC"],
        ["maxBid", "DESC"],
        ["created_at", "ASC"],
      ],
      transaction: t,
    });

    if (!sellers.length) {
      await t.rollback();
      return res.json({
        success: false,
        message: "No eligible seller campaigns found for allocation",
      });
    }

    // 4️⃣ Select top N sellers by adLimit
    const selected = sellers.slice(0, adLimit);
    const selectedIds = selected.map((s) => s.id);

    // 5️⃣ Delete old allocations for this admin campaign & date
    await AdAllocation.destroy({
      where: {
        admin_campaign_id: adminCampaignId,
        allocation_date: allocationDate,
      },
      transaction: t,
    });

    // 6️⃣ Create new allocation rows
    const allocationRows = selected.map((seller, index) => ({
      admin_campaign_id: adminCampaignId,
      seller_campaign_id: seller.id,
      allocation_date: allocationDate,
      slot_index: index + 1,
      allocated_on: new Date(),
    }));

    if (allocationRows.length > 0) {
      await AdAllocation.bulkCreate(allocationRows, { transaction: t });
    }

    console.log("Selected IDs:", selectedIds);

    // 7️⃣ Update `is_active = 1` for selected sellers
    if (selectedIds.length > 0) {
      await Campaign.update(
        { is_active: 1 },
        {
          where: { id: selectedIds },
          transaction: t,
        }
      );
    }

    // 8️⃣ Update `is_active = 0` for *non-selected* sellers in the same campaign
    const otherSellerIds = sellers
      .filter((s) => !selectedIds.includes(s.id))
      .map((s) => s.id);

    console.log("Other seller IDs:", otherSellerIds);

    if (otherSellerIds.length > 0) {
      await Campaign.update(
        { is_active: 0 },
        {
          where: { id: otherSellerIds },
          transaction: t,
        }
      );
    }

    // ✅ Commit transaction
    await t.commit();

    return res.json({
      success: true,
      message: `Successfully allocated ${allocationRows.length}/${adLimit} slots for campaign "${adminCampaign.name}"`,
      data: { allocated: allocationRows.length, adLimit },
    });
  } catch (err) {
    console.error("Allocation error:", err);
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};

// helper: reset daily budgets if last reset date not today
async function resetDailyBudgetsIfNeeded(allocationDate, transaction) {
  // Reset remaining_daily_budget = dailyBudget where last_budget_reset != allocationDate
  await Campaign.update(
    {
      remaining_daily_budget: sequelize.col("dailyBudget"),
      daily_budget_used: 0,
      last_budget_reset: allocationDate,
    },
    {
      where: {
        [Op.or]: [
          { last_budget_reset: { [Op.ne]: allocationDate } },
          { last_budget_reset: { [Op.is]: null } },
        ],
      },
      transaction,
    }
  );
}
