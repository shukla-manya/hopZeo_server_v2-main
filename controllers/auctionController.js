const Campaign = require("../models/Campaign");

// 🧮 Quality Score calculation logic
// (You can fine-tune weights based on real data later)
function calculateQualityScore({ ctr, relevance, conversionRate }) {
  // Normalize all to 1–10 scale
  const ctrScore = Math.min(ctr * 100, 10); // 0.10 ctr = 10 score
  const relevanceScore = relevance * 10; // 0.8 relevance = 8 score
  const conversionScore = Math.min(conversionRate * 500, 10); // 0.02 = 10 score

  // Weighted average (you can adjust weights)
  const totalScore =
    ctrScore * 0.4 + relevanceScore * 0.3 + conversionScore * 0.3;

  // Round to 2 decimals
  return parseFloat(totalScore.toFixed(2));
}

// 🧮 Ad Rank = Bid × Quality Score
function calculateAdRank(bid, qualityScore) {
  const numericBid = parseFloat(bid);
  if (isNaN(numericBid)) return 0;
  return parseFloat((numericBid * qualityScore).toFixed(2));
}

// 🏁 Run Auction Controller
exports.runAuction = async (req, res) => {
  try {
    const { location, category } = req.query;

    // 1️⃣ Fetch all active campaigns
    const campaigns = await Campaign.findAll({
      where: { targetType: "City" }, // example: filter by targetType
    });
    console.log("campaigns", campaigns);

    // 2️⃣ Filter campaigns for this location & category
    const eligibleCampaigns = campaigns.filter((c) => {
      // Parse areaTargeting
      let areaTargets = [];
      try {
        areaTargets = JSON.parse(c.areaTargeting); // first parse
        if (typeof areaTargets === "string") {
          areaTargets = JSON.parse(areaTargets); // second parse if still a string
        }
      } catch (e) {
        areaTargets = [];
      }

      const locMatch = areaTargets.some((a) => a === parseInt(location));

      // Parse categories
      let categories = [];
      try {
        categories = JSON.parse(c.categories); // first parse
        if (typeof categories === "string") {
          categories = JSON.parse(categories); // second parse if still a string
        }
      } catch (e) {
        categories = [];
      }

      const catMatch = categories.some((cat) => cat === parseInt(category));

      return locMatch && catMatch;
    });

    // 3️⃣ Calculate Ad Rank
    const rankedCampaigns = eligibleCampaigns.map((c) => {
      const ctr = c.ctr || 0.05; // default CTR
      const relevance = c.relevance || 0.8; // default relevance
      const conversionRate = c.conversion_rate || 0.02;

      const qualityScore = ctr * 0.4 + relevance * 0.4 + conversionRate * 0.2;

      const adRank = parseFloat(c.maxBid) * qualityScore;

      return {
        id: c.id,
        name: c.name || "Unnamed Campaign",
        bid: c.maxBid,
        qualityScore,
        adRank,
        objective: c.objective,
        seller_id: c.seller_id,
        product: c.product,
      };
    });

    // 4️⃣ Sort descending by Ad Rank
    rankedCampaigns.sort((a, b) => b.adRank - a.adRank);

    // 5️⃣ Return top 3 ads
    res.json({
      success: true,
      data: rankedCampaigns.slice(0, 3),
    });
  } catch (err) {
    console.error("Auction error:", err);
    res.status(500).json({ success: false, message: "Auction failed" });
  }
};
