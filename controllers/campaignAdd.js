const Campaign = require("../models/Campaign");
const fs = require("fs");
const path = require("path");
const AdminCampaign = require("../models/AdminCampaign");
const City = require("../models/City");
const State = require("../models/State");
const Pincode = require("../models/Pincode");
const { Category, Product, Store } = require("../models");
const { Op } = require("sequelize");
const CampaignEvent = require("../models/CampaignEvent");
const CampaignMetric = require("../models/CampaignMatrix");
const multer = require("multer");


const UPLOADS_DIR = path.join(__dirname, "../uploads/campaigns");

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `campaign-${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${ext}`;
    cb(null, unique);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPEG, PNG, WebP, GIF allowed"), false);
  }
};

const uploadCampaignImage = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
}).single("creative"); 

exports.uploadCampaignImage = uploadCampaignImage;

const makeImageUrl = (req, filename) => {
  if (!filename) return null;
  return `${req.protocol}://${req.get("host")}/uploads/campaigns/${filename}`;
};

exports.createCampaign = async (req, res) => {
  try {
    const data = req.body;
    

    if (req.file) {
      data.creative = makeImageUrl(req, req.file.filename);
    }



    // ✅ Safely handle arrays from FormData (avoid double stringify)
    const parseIfStringified = (val) => {
      try {
        const parsed = JSON.parse(val);
        return JSON.stringify(parsed);
      } catch {
        return Array.isArray(val) ? JSON.stringify(val) : JSON.stringify([]);
      }
    };

    data.categories = parseIfStringified(data.categories);
    data.timeTargeting = parseIfStringified(data.timeTargeting);
    data.areaTargeting = parseIfStringified(data.areaTargeting);

    // ✅ Objective-based field handling
    if (data.objective === "Product Boost") {
      if (!data.productId) {
        return res.status(400).json({
          success: false,
          message: "Product ID is required for Product Boost campaigns.",
        });
      }
      // ⚠️ keep store_id as provided (don’t nullify)
    } else if (data.objective === "Store Visit") {
      if (!data.store_id) {
        return res.status(400).json({
          success: false,
          message: "Store ID is required for Store Visit campaigns.",
        });
      }
      data.productId = null;
    } else {
      data.productId = null;
      // data.store_id = null;
    }

    const campaign = await Campaign.create(data);
    res.json({ success: true, campaign });
  } catch (err) {
    console.error("Create Campaign Error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    const campaign = await Campaign.findByPk(id);
    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found",
      });
    }

    if (req.file) {
      if (campaign.creative) {
        try {
          const urlPath = new URL(campaign.creative).pathname;
          const filePath = path.join(
            process.cwd(),
            urlPath.startsWith("/") ? urlPath.slice(1) : urlPath
          );

          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } catch (err) {
          console.error("Error deleting old campaign image:", err);
        }
      }


      const imageUrl = makeImageUrl(req, req.file.filename);
      data.creative = imageUrl;
    }

    const parseIfStringified = (val) => {
      try {
        const parsed = JSON.parse(val);
        return JSON.stringify(parsed);
      } catch {
        return Array.isArray(val) ? JSON.stringify(val) : JSON.stringify([]);
      }
    };

    if (data.categories !== undefined)
      data.categories = parseIfStringified(data.categories);

    if (data.timeTargeting !== undefined)
      data.timeTargeting = parseIfStringified(data.timeTargeting);

    if (data.areaTargeting !== undefined)
      data.areaTargeting = parseIfStringified(data.areaTargeting);

  
    if (data.objective === "Product Boost") {
      if (!data.productId) {
        return res.status(400).json({
          success: false,
          message: "Product ID is required for Product Boost campaigns.",
        });
      }
    } else if (data.objective === "Store Visit") {
      if (!data.store_id) {
        return res.status(400).json({
          success: false,
          message: "Store ID is required for Store Visit campaigns.",
        });
      }
      data.productId = null;
    } else {
      data.productId = null;
    }

    
    const [updated] = await Campaign.update(data, { where: { id } });

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found",
      });
    }

    const updatedCampaign = await Campaign.findByPk(id);

    return res.json({
      success: true,
      message: "Campaign updated successfully",
      campaign: updatedCampaign,
    });
  } catch (err) {
    console.error("Update Campaign Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};


exports.getCampaigns = async (req, res) => {
  try {
    const { Op, fn, col } = require("sequelize");
    const {
      seller_id,
      store_id,
      admin_campaign_id,
      startDate,
      endDate,
      page,
      limit,
      search,
      is_active,
      includeExpired,
    } = req.query;

    const pageInt = parseInt(page, 10) || 1;
    const limitInt = parseInt(limit, 10) || 10;
    const offset = (pageInt - 1) * limitInt;

    const where = {};

    // ✅ Basic filters
    if (seller_id) where.seller_id = seller_id;
    if (store_id) where.store_id = store_id;
    if (admin_campaign_id) where.admin_campaign_id = admin_campaign_id;

    // ✅ Handle is_active (supports 1/0, true/false)
    if (typeof is_active !== "undefined" && is_active !== "") {
      const activeVal =
        is_active === "1" ||
        is_active === 1 ||
        is_active === true ||
        is_active === "true"
          ? 1
          : 0;
      where.is_active = activeVal;
    }

    // ✅ Date logic — flexible and UTC-safe
    if (startDate && endDate) {
      where[Op.and] = [
        { startDate: { [Op.lte]: new Date(endDate) } },
        { endDate: { [Op.gte]: new Date(startDate) } },
      ];
    } else if (!includeExpired || includeExpired === "false") {
      // Default: show only active campaigns (endDate >= current UTC time)
      where.endDate = { [Op.gte]: fn("UTC_TIMESTAMP") };
    }

    // ✅ Includes with relations
    const include = [
      {
        model: AdminCampaign,
        as: "adminCampaign",
        attributes: ["id", "name", "created_at"],
        where: {},
        required: false,
      },
      {
        model: Product,
        as: "product",
        attributes: [
          "id",
          "name",
          "product_code",
          "sku_id",
          "selling_price",
          "mrp",
          "quantity",
          "image_1",
        ],
        where: {},
        required: false,
      },
      {
        model: Store,
        as: "store",
        attributes: ["id", "name", "slug"],
        where: {},
        required: false,
      },
    ];

    // ✅ Optional search across related models
    if (search && search.trim() !== "") {
      const likeExpr = `%${search.trim()}%`;

      include[0].where = { name: { [Op.like]: likeExpr } };
      include[1].where = { name: { [Op.like]: likeExpr } };
      include[2].where = { name: { [Op.like]: likeExpr } };

      include.forEach((inc) => (inc.required = false));
    }

    // ✅ Query with pagination + sorting
    const result = await Campaign.findAndCountAll({
      where,
      include,
      limit: limitInt,
      offset: offset,
      order: [["created_at", "DESC"]],
      distinct: true,
    });

    // ✅ Build response
    const campaigns = result.rows;
    const total = result.count;

    // ✅ NEW: Fetch metrics for each campaign based on admin_campaign_id
    const campaignsWithMetrics = await Promise.all(
      campaigns.map(async (campaign) => {
        const campaignData = campaign.toJSON();

        // Normalize date-only strings for comparison (campaign.startDate/endDate may include time)
        const startDateOnly = campaignData.startDate
          ? new Date(campaignData.startDate).toISOString().split("T")[0]
          : null;
        const endDateOnly = campaignData.endDate
          ? new Date(campaignData.endDate).toISOString().split("T")[0]
          : null;

        // Build metrics where clause: campaign_metrics.campaign_id = admin_campaign_id
        const metricWhere = { campaign_id: campaignData.id };

        // If campaign has a date window, restrict metrics to that window
        if (startDateOnly && endDateOnly) {
          metricWhere.date = { [Op.between]: [startDateOnly, endDateOnly] };
        }

        // Aggregate sums for impressions, clicks and spend
        const agg = await CampaignMetric.findOne({
          where: metricWhere,
          attributes: [
            [fn("COALESCE", fn("SUM", col("impressions")), 0), "impressions"],
            [fn("COALESCE", fn("SUM", col("clicks")), 0), "clicks"],
            [fn("COALESCE", fn("SUM", col("spend")), 0), "spend"],
          ],
          raw: true,
        });

        // Attach aggregated metrics (numbers with stable formatting)
        campaignData.metrics = {
          impressions: Number(agg?.impressions || 0),
          clicks: Number(agg?.clicks || 0),
          spend:
            agg?.spend !== undefined && agg?.spend !== null
              ? parseFloat(agg.spend).toFixed(2)
              : "0.00",
        };

        return campaignData;
      })
    );
    res.json({
      success: true,
      data: {
        campaigns: campaignsWithMetrics,
        pagination: {
          totalPages: Math.ceil(total / limitInt),
          currentPage: pageInt,
          totalItems: total,
        },
      },
    });
  } catch (err) {
    console.error("Error fetching campaigns:", err);
    res
      .status(500)
      .json({ success: false, message: err.message || "Server error" });
  }
};

exports.getRankedCampaigns = async (req, res) => {
  try {
    // ✅ Call existing logic
    const result = await exports.getCampaigns(req.query);
    const { campaigns, pagination } = result;

    // 🔢 Group by admin_campaign_id and assign rank based on maxBid
    const grouped = {};
    campaigns.forEach((campaign) => {
      const adminId = campaign.admin_campaign_id;
      if (!grouped[adminId]) grouped[adminId] = [];
      grouped[adminId].push(campaign);
    });

    // 🏆 Assign rank inside each group
    Object.values(grouped).forEach((group) => {
      group
        .sort((a, b) => parseFloat(b.maxBid) - parseFloat(a.maxBid))
        .forEach((campaign, index) => {
          campaign.dataValues.rank = index + 1;
        });
    });

    // 🧩 Flatten again
    const rankedCampaigns = Object.values(grouped).flat();

    res.json({
      success: true,
      data: {
        campaigns: rankedCampaigns,
        pagination,
      },
    });
  } catch (err) {
    console.error("Error fetching ranked campaigns:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.getCampaignById = async (req, res) => {
  console.log("Fetching campaign by ID:", req.params.id);
  try {
    const { id } = req.params;

    const campaign = await Campaign.findOne({
      where: { id },
      include: [
        {
          model: AdminCampaign,
          as: "adminCampaign",
          attributes: ["id", "name", "created_at"],
        },
        {
          model: Product, // ✅ include full product
          as: "product",
          attributes: [
            "id",
            "name",
            "cost_price",
            "product_code",
            "selling_price",
            "mrp",
            "quantity",
            "image_1",
            "product_type",
          ], // whatever fields you need
        },
      ],
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found",
      });
    }

    // 🧠 Parse stored string fields safely
    const parseArray = (val) => {
      try {
        let parsed = JSON.parse(val);
        if (typeof parsed === "string") parsed = JSON.parse(parsed);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return [];
      }
    };

    const areaIds = parseArray(campaign.areaTargeting);
    const categoryIds = parseArray(campaign.categories);

    let areaData = [];
    if (campaign.targetType === "City") {
      areaData = await City.findAll({
        where: { id: areaIds },
        attributes: ["id", "name"],
      });
    } else if (campaign.targetType === "State") {
      areaData = await State.findAll({
        where: { id: areaIds },
        attributes: ["id", "name"],
      });
    } else if (campaign.targetType === "Pincode") {
      areaData = await Pincode.findAll({
        where: { id: areaIds },
        attributes: ["id", "code"], // assuming your model uses 'code'
      });
    }

    const categoryData = await Category.findAll({
      where: { id: categoryIds },
      attributes: ["id", "name"],
    });

    // 🧩 Replace numeric IDs with full objects
    const finalCampaign = {
      ...campaign.toJSON(),
      areaTargeting: areaData.map((a) => ({
        value: a.id,
        label: a.name || a.code,
      })),
      categories: categoryData.map((c) => ({
        value: c.id,
        label: c.name,
      })),
    };

    res.json({
      success: true,
      data: finalCampaign,
    });
  } catch (err) {
    console.error("Error fetching campaign:", err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.deleteCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    await Campaign.destroy({ where: { id } });
    res.json({ success: true, message: "Campaign deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
exports.toggleCampaignStatus = async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign)
      return res
        .status(404)
        .json({ success: false, message: "Campaign not found" });

    const adminCampaign = await AdminCampaign.findByPk(
      campaign.admin_campaign_id
    );
    if (!adminCampaign)
      return res
        .status(404)
        .json({ success: false, message: "Admin campaign not found" });

    const activeCount = await Campaign.count({
      where: { admin_campaign_id: adminCampaign.id, is_active: 1 },
    });

    // case 1: activating a campaign
    if (!campaign.is_active) {
      if (activeCount >= adminCampaign.ad_limit) {
        // if replaceId provided, deactivate that campaign
        if (req.body.replaceId) {
          const replace = await Campaign.findByPk(req.body.replaceId);
          if (replace && replace.is_active) {
            replace.is_active = 0;
            await replace.save();
          } else {
            return res.status(400).json({
              success: false,
              message: "Replacement campaign not found or already inactive.",
            });
          }
        } else {
          return res.status(400).json({
            success: false,
            message: `Ad limit (${adminCampaign.ad_limit}) reached.`,
          });
        }
      }
    }

    // toggle current campaign
    campaign.is_active = !campaign.is_active;
    await campaign.save();

    return res.json({
      success: true,
      message: `Campaign ${
        campaign.is_active ? "activated" : "deactivated"
      } successfully.`,
    });
  } catch (err) {
    console.error("Toggle error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
exports.addImpression = async (req, res) => {
  try {
    const { id } = req.params;
    const { count = 1 } = req.body; // 👈 ADD THIS

    const campaign = await Campaign.findByPk(id);
    if (!campaign || !campaign.is_active) {
      return res.status(400).json({ message: "Inactive campaign" });
    }

    const today = new Date().toISOString().split("T")[0];

    // Update or create today's metric row
    const [metric] = await CampaignMetric.findOrCreate({
      where: { campaign_id: id, date: today },
      defaults: { impressions: count },
    });

    if (!metric.isNewRecord) {
      metric.impressions += count;
      await metric.save();
    }

    // Bulk create event rows
    const events = [];
    for (let i = 0; i < count; i++) {
      events.push({ campaign_id: id, event_type: "impression" });
    }
    await CampaignEvent.bulkCreate(events);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error recording impressions" });
  }
};

exports.addClick = async (req, res) => {
  try {
    const { id } = req.params;
    const { count = 1 } = req.body; // 👈 ADD THIS (bulk support)

    const campaign = await Campaign.findByPk(id);
    if (!campaign || !campaign.is_active) {
      return res.status(400).json({ message: "Inactive campaign" });
    }

    const today = new Date().toISOString().split("T")[0];

    // Find or create today's metric row
    const [metric] = await CampaignMetric.findOrCreate({
      where: { campaign_id: id, date: today },
      defaults: { clicks: count }, // 👈 bulk insert
    });

    // If already exists → add count
    if (!metric.isNewRecord) {
      metric.clicks += count;
      await metric.save();
    }

    // Create events in bulk using single query instead of loop
    const clickEvents = [];
    for (let i = 0; i < count; i++) {
      clickEvents.push({ campaign_id: id, event_type: "click" });
    }
    await CampaignEvent.bulkCreate(clickEvents);

    // Deduct CPC budget (count times)
    if (campaign.biddingType === "CPC" && campaign.budgetType === "Lifetime") {
      campaign.remaining_daily_budget =
        parseFloat(campaign.remaining_daily_budget || 0) -
        parseFloat(campaign.maxBid || 0) * count;

      await campaign.save();
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error recording clicks" });
  }
};
