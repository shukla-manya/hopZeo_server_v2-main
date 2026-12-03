// controllers/visualCompareController.js 
const visualSearchService = require('../services/visualSearchService');
const fs = require('fs').promises;

exports.compareFromProductPage = async (req, res) => {
  try {
    const { title, productUrl, imageUrl } = req.body;

    if (!title && !productUrl && !imageUrl) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one: title, productUrl, or imageUrl"
      });
    }

    let results = [];

    // --- Strategy 1: Search by Product URL (Google Lens) ---
    if (productUrl) {
      try {
        const fromUrl = await visualSearchService.searchByProductUrl(productUrl);
        if (Array.isArray(fromUrl)) {
          results.push(...fromUrl);
        }
      } catch (err) {
        // Log warning but continue to next strategy gracefully
        console.warn(`Visual search (URL) failed: ${err.message}`);
      }
    }

    // --- Strategy 2: Search by Title (Google Shopping) ---
    // Fallback if we have fewer than 4 results and a title is available
    if (results.length < 4 && title) {
      try {
        const fromText = await visualSearchService.searchByText(title);
        if (Array.isArray(fromText)) {
          results.push(...fromText);
        }
      } catch (err) {
        console.warn(`Text search failed: ${err.message}`);
      }
    }

    // --- Strategy 3: Search by Image (Google Lens) ---
    // Fallback if we still have fewer than 4 results and an image is available
    if (results.length < 4 && imageUrl) {
      try {
        const fromImage = await visualSearchService.searchByImage(imageUrl);
        if (Array.isArray(fromImage)) {
          results.push(...fromImage);
        }
      } catch (err) {
        console.warn(`Visual search (Image) failed: ${err.message}`);
      }
    }

    // Remove duplicate links based on the 'link' property
    const uniqueResults = results.reduce((acc, current) => {
      const exists = acc.find(item => item.link === current.link);
      if (!exists) acc.push(current);
      return acc;
    }, []);

    // Sort by price (lowest first)
    uniqueResults.sort((a, b) => {
      const priceA = parseFloat(a.price) || 999999;
      const priceB = parseFloat(b.price) || 999999;
      return priceA - priceB;
    });

    res.json({
      success: true,
      count: uniqueResults.length,
      cheapest: uniqueResults[0] || null,
      matches: uniqueResults.slice(0, 10)
    });

  } catch (error) {
    // This catch block now only handles critical errors (like DB connection or server issues)
    // individual search errors are handled above.
    console.error("Critical Compare Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Comparison failed",
      error: error.message
    });
  }
};

exports.searchProductByImage = async (req, res) => {
 
};