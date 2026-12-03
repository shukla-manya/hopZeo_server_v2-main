// Example Seeder/Migration file (e.g., seeders/hsnRatesSeeder.js)
const HsnGstRate = require('../models/HsnGstRate'); 

const hsnRatesData = [
  { 
    hsn_code: '995401',           // Construction Services - 5% Example
    gst_rate: 5.00, 
    description: 'Residential Construction Services (Affordable Housing)' 
  },
  { 
    hsn_code: '8471',             // Computers/Laptops - 18% Example
    gst_rate: 18.00, 
    description: 'Automatic data processing machines and units thereof' 
  },
  { 
    hsn_code: '5208',             // Woven Fabrics - 5% Example
    gst_rate: 5.00, 
    description: 'Woven fabrics of cotton, 1000 rupees/meter se kam' 
  },
  { 
    hsn_code: '2106',             // Food preparations N.E.S. - 18% Example
    gst_rate: 18.00, 
    description: 'Food preparations not elsewhere specified or included' 
  },
  { 
    hsn_code: '0405',             // Butter, Ghee, Cheese - 12% Example
    gst_rate: 12.00, 
    description: 'Butter, Ghee, Cheese (Pre-packaged and labelled)' 
  },
  { 
    hsn_code: '9991',             // Nil/Exempt Services (e.g., Education/Health) - 0% Example
    gst_rate: 0.00, 
    description: 'Nil/Exempt HSN/SAC code (For exempted goods/services)' 
  },
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // for restrict ignoreDuplicates
    await HsnGstRate.bulkCreate(hsnRatesData, { ignoreDuplicates: true });
  },
  down: async (queryInterface, Sequelize) => {
    // for rollback seeder
    const hsnCodes = hsnRatesData.map(rate => rate.hsn_code);
    await queryInterface.bulkDelete('hsn_gst_rates', { hsn_code: hsnCodes }, {});
  }
};