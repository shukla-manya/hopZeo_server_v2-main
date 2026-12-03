// services/visualSearchService.js 
const SerpApi = require('google-search-results-nodejs');
const search = new SerpApi.GoogleSearch(process.env.SERPAPI_KEY);

class VisualSearchService {
  async _run(params) {
    return new Promise((resolve, reject) => {
      search.json(params, (data) => {
        if (data.error) return reject(new Error(data.error));
        resolve(data);
      });
    });
  }

  async searchByImage(imageInput) {
    let url = imageInput;
    // Handle local uploads by prepending the base URL
    if (imageInput.startsWith('uploads/')) {
      const base = (process.env.BASE_URL || 'http://localhost:5001').replace(/\/$/, '');
      url = `${base}/${imageInput}`;
    }
    
    // FIX: Changed 'image_url' to 'url'. 
    // The google_lens engine requires the parameter to be named 'url'.
    const data = await this._run({ engine: "google_lens", url: url, gl: "in", hl: "en" });
    
    return this._filter(data.visual_matches || []);
  }

  async searchByProductUrl(pageUrl) {
    const data = await this._run({ engine: "google_lens", url: pageUrl, gl: "in", hl: "en" });
    return this._filter(data.visual_matches || []);
  }

  async searchByText(query) {
    const data = await this._run({
      engine: "google_shopping",
      q: query,
      gl: "in",
      hl: "en",
      num: 30
    });
    const items = data.shopping_results || data.inline_shopping_results || [];
    return this._filter(items);
  }

  _filter(items) {
    const platforms = ['amazon.in','flipkart','myntra','ajio','meesho','tatacliq','nykaa','snapdeal','jiomart'];
    
    return items
      .map(item => {
        const link = (item.link || '').toLowerCase();
        // Filter mainly by known platforms
        if (!platforms.some(p => link.includes(p))) return null;

        let price = 'N/A';
        if (item.price?.value) price = item.price.value;
        else if (item.extracted_price) price = item.extracted_price;
        else if (item.price) price = item.price;

        const clean = price.toString().replace(/[^\d.]/g, '');

        return {
          title: item.title || 'No title',
          price: clean || 'N/A',
          source: link.split('/')[2]?.replace('www.', '').split('.')[0] || 'unknown',
          link: item.link,
          thumbnail: item.thumbnail || item.image || ''
        };
      })
      .filter(Boolean)
      .filter(i => i.price !== 'N/A' && i.link);
  }
}

module.exports = new VisualSearchService();