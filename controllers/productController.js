const { Op, fn, col, where: sequelizeWhere, Sequelize } = require("sequelize");
const Product = require("../models/Product");
const Store = require("../models/Store");
const Category = require("../models/Category");
const SubCategory = require("../models/SubCategory");
const ProductMedia = require("../models/ProductMedia");
const { v4: uuidv4 } = require("uuid");
const Brand = require("../models/Brand");
const SubcategoryChild = require("../models/SubcategoryChild");
const ProductSku = require("../models/ProductSku");
const Size = require("../models/Size");
const Colour = require("../models/Colour");
const { stringify } = require("csv-stringify/sync");
const gstRateService = require("../services/gstRateService");
const { calculateGstForProduct } = require("../services/gstService");
const RecentlyViewed = require("../models/RecentlyViewed");
const RecentSearch = require("../models/RecentSearch");

const { literal } = Sequelize;
const generateSlug = (name) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim("-");
};

exports.getProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      search = "",
      store_slug = "",
      store_wise = "",
      brand_slug = "",
      min_price = "",
      max_price = "",
      is_active = "",
      is_featured = "",
      min_discount = "",
      max_discount = "",
      store_id = "",
      sort_by = "random",
      click_count = "",
    } = req.query;
    // if (search && req.user && req.user.id) {
    //   RecentSearch.upsert({
    //         userId: req.user.id,
    //         searchTerm: search.trim().toLowerCase(),
    //         }).catch(err => {
    //           console.error("Error logging recent search:", err);
    //       });
    //     }
    // Unified store slug variable: Checks for 'store_wise' first, then 'store_slug'
    const storeSlugToUse = store_wise || store_slug;

    const rawSlug =
      req.query.category_slug ?? req.query.category ?? req.query.slug ?? "";
    const slug = rawSlug ? rawSlug.toLowerCase() : "";
    const conditions = [];

    if (search)
      conditions.push({
        [Op.or]: [
          { name: { [Op.like]: `%${search}%` } },
          { product_code: { [Op.like]: `%${search}%` } },
          { sku_id: { [Op.like]: `%${search}%` } },
        ],
      });
    if (store_id) {
      conditions.push({ store_id: req.query.store_id });
    }
    if (store_slug) {
      const store = await Store.findOne({
        where: { slug: storeSlugToUse },
        attributes: ["id"],
      });
      if (!store)
        return res.json({
          success: true,
          message: "No products found for this store",
          products: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0,
          },
        });
      conditions.push({ store_id: store.id });
    }

    // --- BRAND FILTERING LOGIC (EXISTING) ---
    if (brand_slug) {
      const brand = await Brand.findOne({
        where: { slug: brand_slug },
        attributes: ["id"],
      });
      if (!brand)
        return res.json({
          success: true,
          message: "No products found for this brand",
          products: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0,
          },
        });
      conditions.push({ brand_id: brand.id });
    }

    // --- CATEGORY/SLUG FILTERING LOGIC (EXISTING) ---
    if (rawSlug) {
      let mainCategory = null;
      let subCategory = null;

      // Check if input is a numeric ID
      const isId = !isNaN(rawSlug) && !isNaN(parseFloat(rawSlug));

      if (isId) {
        // Input is a number, treat as ID
        // Pehle Category table mein ID check karein
        mainCategory = await Category.findByPk(rawSlug, { attributes: ["id"] });

        // Agar Category mein nahi mila, toh SubCategory mein check karein
        if (!mainCategory) {
          subCategory = await SubCategory.findByPk(rawSlug, {
            attributes: ["id"],
          });
        }
      } else {
        // Input is a string, treat as Slug (Old Logic)
        const slug = rawSlug.toLowerCase();

        mainCategory = await Category.findOne({
          where: sequelizeWhere(fn("LOWER", col("slug")), slug),
          attributes: ["id"],
        });

        if (!mainCategory) {
          subCategory = await SubCategory.findOne({
            where: sequelizeWhere(fn("LOWER", col("slug")), slug),
            attributes: ["id"],
          });
        }
      }
      if (mainCategory) {
        const subCategories = await SubCategory.findAll({
          where: { category_id: mainCategory.id },
          attributes: ["id"],
        });
        const subCategoryIds = subCategories.map((sc) => sc.id);
        if (subCategoryIds.length) {
          conditions.push({ sub_category_id: { [Op.in]: subCategoryIds } });
        } else {
          conditions.push({ category_id: mainCategory.id });
        }
      } else if (subCategory) {
        conditions.push({ sub_category_id: subCategory.id });
      } else {
        return res.json({
          success: true,
          message: `No products found for category slug: "${rawSlug}"`,
          products: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0,
          },
        });
      }
    }

    if (is_active !== "") conditions.push({ is_active: is_active === "true" });
    if (is_featured !== "")
      conditions.push({ is_featured: is_featured === "true" });

    // --- PRICE RANGE FILTERING (EXISTING) ---
    if (min_price || max_price) {
      const priceFilter = {};
      if (min_price) priceFilter[Op.gte] = parseFloat(min_price);
      if (max_price) priceFilter[Op.lte] = parseFloat(max_price);
      conditions.push({ selling_price: priceFilter });
    }
    // --- NEW MIN/MAX DISCOUNT FILTER ---
    const minDiscountValue = parseFloat(min_discount);
    const maxDiscountValue = parseFloat(max_discount);

    const hasMin = !isNaN(minDiscountValue) && minDiscountValue >= 0;
    const hasMax = !isNaN(maxDiscountValue) && maxDiscountValue <= 100;

    if (hasMin || hasMax) {
      // Base conditions for a valid discount:
      // 1. MRP must be a positive number
      // 2. Selling price must be strictly less than MRP
      conditions.push({
        mrp: { [Op.ne]: null, [Op.gt]: 0 },
        // selling_price: { [Op.lt]: col("mrp") },
      });
      conditions.push(
        sequelizeWhere(col("Product.selling_price"), Op.lt, col("Product.mrp"))
      );
      const discountCalc = literal(
        "(((`Product`.`mrp` - `Product`.`selling_price`) / `Product`.`mrp`) * 100)"
      );

      if (hasMin && hasMax) {
        // Case 1: Both min and max are provided (e.g., 1 to 75, or 75 to 75)
        conditions.push({
          [Op.and]: [
            // FIX: Use sequelizeWhere (which is the alias for 'where')
            sequelizeWhere(discountCalc, { [Op.gte]: minDiscountValue }),
            sequelizeWhere(discountCalc, { [Op.lte]: maxDiscountValue }),
          ],
        });
      } else if (hasMin) {
        // Case 2: Only min is provided
        // FIX: Use sequelizeWhere
        conditions.push(
          sequelizeWhere(discountCalc, { [Op.gte]: minDiscountValue })
        );
      } else if (hasMax) {
        // Case 3: Only max is provided
        // FIX: Use sequelizeWhere
        conditions.push(
          sequelizeWhere(discountCalc, { [Op.lte]: maxDiscountValue })
        );
      }
    }
    const orderClause = [
      [{ model: ProductMedia, as: "productMedia" }, "media_order", "ASC"],
    ];

    // Primary sort (jo pehle lagega)
    switch (sort_by) {
      case "date_asc":
        orderClause.unshift(["createdAt", "ASC"]);
        break;
      case "date_desc":
        orderClause.unshift(["createdAt", "DESC"]);
        break;
      case "price_asc":
        orderClause.unshift(["selling_price", "ASC"]);
        break;
      case "price_desc":
        orderClause.unshift(["selling_price", "DESC"]);
        break;
      case "random": // "random" case
        orderClause.unshift(Sequelize.literal("RAND()"));
        break;
      default: // aur "default" case
        orderClause.unshift(Sequelize.literal("RAND()")); // <-- AB YEH DEFAULT HAI
        break;
    }
    const whereClause = conditions.length ? { [Op.and]: conditions } : {};
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows: products } = await Product.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset,
      order: orderClause,
      attributes: { include: ["click_count"] },
      include: [
        { model: Store, as: "store", attributes: ["id", "name", "slug"] },
        {
          model: Category,
          as: "category",
          attributes: ["id", "name", "slug"],
          required: false,
        },
        {
          model: SubCategory,
          as: "subCategory",
          attributes: ["id", "name", "slug"],
          required: false,
          include: [
            {
              model: Category,
              as: "category",
              attributes: ["id", "name", "slug"],
              required: false,
            },
          ],
        },
        {
          model: ProductSku,
          as: "skus",
          attributes: [
            "id",
            "product_id",
            "size_id",
            "selling_price",
            "cost_price",
            "mrp_price",
            "quantity",
            "length",
            "breadth",
            "height",
            "weight",
            "volume",
            "colour",
            "sku_code",
          ],
          include: [
            {
              model: Size,
              as: "size",
              attributes: ["id", "name", "description"],
              required: false,
            },
            {
              model: Colour,
              as: "colourDetails",
              attributes: ["id", "name", "code", "description"],
              required: false,
            },
          ],
          required: false,
        },
        {
          model: ProductMedia,
          as: "productMedia",
          attributes: ["id", "media_type", "media_url", "media_order"],
          required: false,
        },
      ],
      distinct: true,
    });

    // --- POST-PROCESSING & RESPONSE (EXISTING) ---
    const subCategoryIds = products
      .map((p) => p.subCategory?.id)
      .filter((id) => id != null);
    const subCategoryChildren = await SubcategoryChild.findAll({
      where: { sub_categories_id: subCategoryIds },
      attributes: [
        "id",
        "subcategories_name",
        "subcategories_slug",
        "sub_categories_id",
      ],
    });

    const mappedProducts = products.map((p) => {
      const data = p.toJSON();
      if (data.skus && Array.isArray(data.skus)) {
          data.skus = data.skus.map(sku => {
              const sizeName = sku.size ? sku.size.name : null;
              // Remove the 'size' object
              delete sku.size;
              // Add flat 'size_name'
              return { ...sku, size_name: sizeName };
          });
      }
      let discount = 0;

      // Use parseFloat to convert database strings to numbers
      const mrp = parseFloat(data.mrp);
      const sellingPrice = parseFloat(data.selling_price);

      // Now the math will work correctly
      if (mrp && mrp > 0 && sellingPrice < mrp) {
        discount = Math.round(((mrp - sellingPrice) / mrp) * 100);
      }
      data.discount_percentage = discount;
      const unifiedCategory =
        data.subCategory?.category || data.category || null;
      const subCategory = data.subCategory
        ? {
            id: data.subCategory.id,
            name: data.subCategory.name,
            slug: data.subCategory.slug,
          }
        : null;
      const children = subCategory
        ? subCategoryChildren.filter(
            (child) => child.sub_categories_id === subCategory.id
          )
        : [];
      return { ...data, category: unifiedCategory, subCategory, children };
    });

    // ** CHANGE 2: Har product par GST calculate karein **
    const productsWithGst = mappedProducts.map((product) =>
      calculateGstForProduct(product)
    );

    return res.json({
      success: true,
      message: "Products retrieved successfully",
      products: productsWithGst,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("ERROR getProducts:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve products",
      error: err.message,
    });
  }
};

exports.getProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id, {
      attributes: { include: ["click_count"] },
      include: [
        { model: Store, as: "store", attributes: ["id", "name", "slug"] },
        { model: Category, as: "category", attributes: ["id", "name", "slug"] },
        {
          model: ProductMedia,
          as: "productMedia",
          attributes: ["id", "media_type", "media_url", "media_order"],
          where: { is_active: true },
          required: false,
          order: [["media_order", "ASC"]],
        },
        {
          model: SubCategory,
          as: "subCategory",
          attributes: ["id", "name", "slug"],
          required: false,
          include: [
            {
              model: Category,
              as: "category",
              attributes: ["id", "name", "slug"],
              required: false,
            },
          ],
        },

        {
          model: ProductSku,
          as: "skus",
          required: false,
          include: [
            {
              model: Size,
              as: "size",
              attributes: ["id", "name", "description"],
              required: false,
            },
            {
              model: Colour,
              as: "colourDetails",
              attributes: ["id", "name", "code", "description"],
              required: false,
            },
          ],
          attributes: [
            "id",
            "product_id",
            "size_id",
            "selling_price",
            "cost_price",
            "mrp_price",
            "quantity",
            "length",
            "breadth",
            "height",
            "weight",
            "volume",
            "colour",
            "sku_code",
          ],
        },
      ],
    });

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }
    if (req.user && req.user.id) {
      RecentlyViewed.upsert({
        userId: req.user.id,
        productId: product.id,
      }).catch((err) => {
        console.error("Error logging recently viewed product:", err);
      });
    }

    // ** CHANGE 3: Single product par GST calculate karein **
    let productData = product.toJSON();

    if (productData.skus && Array.isArray(productData.skus)) {
      productData.skus = productData.skus.map((sku) => {
        const sizeName = sku.size ? sku.size.name : null;
        delete sku.size; // Nested object hataya
        return { ...sku, size_name: sizeName }; // Flat name add kiya
      });
    }

    // Match getProducts post-processing: compute discount_percentage, unify category/subCategory, and fetch children
    let discount = 0;
    const mrp = parseFloat(productData.mrp);
    const sellingPrice = parseFloat(productData.selling_price);
    if (mrp && mrp > 0 && sellingPrice < mrp) {
      discount = Math.round(((mrp - sellingPrice) / mrp) * 100);
    }
    productData.discount_percentage = discount;

    const unifiedCategory = productData.subCategory?.category || productData.category || null;
    const subCategory = productData.subCategory
      ? {
          id: productData.subCategory.id,
          name: productData.subCategory.name,
          slug: productData.subCategory.slug,
        }
      : null;

    let children = [];
    if (subCategory) {
      const subCategoryChildren = await SubcategoryChild.findAll({
        where: { sub_categories_id: subCategory.id },
        attributes: [
          "id",
          "subcategories_name",
          "subcategories_slug",
          "sub_categories_id",
        ],
      });
      children = subCategoryChildren;
    }

    productData = { ...productData, category: unifiedCategory, subCategory, children };

    const productWithGst = calculateGstForProduct(productData);

    res.json({
      success: true,
      message: "Product retrieved successfully",
      product: productWithGst,
    });
  } catch (error) {
    console.error("Get product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve product",
      error: error.message,
    });
  }
};

// ** CHANGE 4: Naya function HSN code se search karne ke liye **
exports.getProductsByHsn = async (req, res) => {
  try {
    const { hsn_code } = req.params;
    const products = await Product.findAll({ where: { hsn_code } });

    if (!products || products.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: `No products with HSN: ${hsn_code}` });
    }

    const productsWithGst = products.map((product) =>
      calculateGstForProduct(product)
    );

    res.status(200).json({
      success: true,
      message: "Products retrieved successfully",
      products: productsWithGst,
    });
  } catch (error) {
    console.error("Error fetching products by HSN:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

exports.createProduct = async (req, res) => {
  try {
    let productData = req.body;

    // If body is a string (FormData), parse it
    if (typeof productData === "string") {
      try {
        productData = JSON.parse(productData);
      } catch (err) {
        console.warn("createProduct: failed to parse body JSON:", err);
        return res.status(400).json({
          success: false,
          message: "Invalid request body",
        });
      }
    }

    // Parse SKUs if sent as JSON string (FormData)
    if (productData.skus && typeof productData.skus === "string") {
      try {
        productData.skus = JSON.parse(productData.skus);
      } catch (err) {
        console.warn("createProduct: failed to parse skus JSON:", err);
        productData.skus = [];
      }
    }

    // Handle uploaded files (images/videos)
    if (req.files) {
      Object.keys(req.files).forEach((fieldName) => {
        if (req.files[fieldName]?.[0]) {
          productData[
            fieldName
          ] = `${process.env.BASE_URL}/uploads/products/${req.files[fieldName][0].filename}`;
        }
      });
    }

    // Generate product_code if not provided
    const lastProduct = await Product.findOne({
      order: [["createdAt", "DESC"]],
      attributes: ["product_code"],
    });
    let nextNumber = 1;
    if (lastProduct?.product_code) {
      const match = lastProduct.product_code.match(/\d+$/);
      if (match) nextNumber = parseInt(match[0]) + 1;
    }
    productData.product_code =
      productData.product_code || `PROD-${String(nextNumber).padStart(4, "0")}`;

    // Auto GST from HSN
    if (productData.hsn_code) {
      const correctGstRate = await gstRateService.getGstRateByHsn(
        productData.hsn_code
      );
      if (correctGstRate !== null) productData.gst_percentage = correctGstRate;
    }

    // Required fields
    const requiredFields = [
      "sku_id",
      "name",
      "selling_price",
      "cost_price",
      "quantity",
      "store_id",
      "category_id",
      // "sub_category_id",
    ];
    for (const field of requiredFields) {
      if (!productData[field] && productData[field] !== 0) {
        return res.status(400).json({
          success: false,
          message: `Missing required field: ${field}`,
        });
      }
    }

    // Prepare product defaults
    if (!productData.id) productData.id = uuidv4();
    productData.is_active = productData.is_active ?? true;
    productData.is_featured = productData.is_featured ?? false;
    if (!productData.sub_category_id) productData.sub_category_id = null;
    if (!productData.brand_id) productData.brand_id = null;
    if (!productData.slug && productData.name) {
      const slug = generateSlug(productData.name);
      const existingProduct = await Product.findOne({ where: { slug } });
      if (existingProduct) {
        return res.status(400).json({
          success: false,
          message: "Product with this name/slug already exists",
        });
      }
      productData.slug = slug;
    }

    // Create product
    const product = await Product.create(productData);

    // Create SKUs if provided
    if (Array.isArray(productData.skus) && productData.skus.length > 0) {
      for (const sku of productData.skus) {
        const skuRow = {
          id: uuidv4(),
          product_id: product.id,
          size_id: sku.size_id || null,
          selling_price: sku.selling_price ?? sku.sellingprice ?? 0,
          cost_price: sku.cost_price ?? sku.costprice ?? 0,
          mrp_price: sku.mrp_price ?? sku.mrp ?? sku.mrpprice ?? 0,
          quantity: sku.quantity ?? 0,
          length: sku.length ?? null,
          breadth: sku.breadth ?? sku.width ?? null,
          height: sku.height ?? null,
          weight: sku.weight ?? null,
          volume: sku.volume ?? null,
          colour: sku.colour ?? sku.color ?? null,
          sku_code:
            sku.sku_code ||
            `${product.sku_id || product.product_code || product.id}_${
              sku.size_id || ""
            }`,
        };
        await ProductSku.create(skuRow);
      }
    }

    // Fetch complete product with relations (including skus)
    const includeArray = [
      { model: Store, as: "store", attributes: ["id", "name"] },
      { model: Category, as: "category", attributes: ["id", "name"] },
      {
        model: ProductMedia,
        as: "productMedia",
        where: { is_active: true },
        required: false,
        order: [["media_order", "ASC"]],
      },
    ];

    // Only include SKUs if they were created
    if (Array.isArray(productData.skus) && productData.skus.length > 0) {
      includeArray.push({
        model: ProductSku,
        as: "skus",
        include: [
          {
            model: Size,
            as: "size",
            attributes: ["id", "name", "description"],
            required: false,
          },
          {
            model: Colour,
            as: "colourDetails",
            attributes: ["id", "name", "code", "description"],
            required: false,
          },
        ],
      });
    }

    const createdProduct = await Product.findByPk(product.id, {
      include: includeArray,
    });

    const productWithGst = calculateGstForProduct(createdProduct);
    const response = productWithGst.toJSON
      ? productWithGst.toJSON()
      : productWithGst;

    // Remove skus key if no SKUs were created
    if (!Array.isArray(productData.skus) || productData.skus.length === 0) {
      delete response.skus;
    }

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      product: response,
    });
  } catch (error) {
    console.error("Create product error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create product",
      error: error.message,
    });
  }
};

// ...existing code...

exports.updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    let productData = req.body;

    if (typeof productData === "string") {
      try {
        productData = JSON.parse(productData);
      } catch (err) {
        console.warn("updateProduct: failed to parse body JSON:", err);
        return res.status(400).json({
          success: false,
          message: "Invalid request body",
        });
      }
    }

    // Parse SKUs if sent as JSON string
    if (productData.skus && typeof productData.skus === "string") {
      try {
        productData.skus = JSON.parse(productData.skus);
      } catch (err) {
        console.error("Failed to parse SKUs JSON:", err);
        productData.skus = [];
      }
    }

    const existingProduct = await Product.findByPk(id);
    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Get existing SKU IDs and incoming SKU IDs
    const existingSkuIds = await ProductSku.findAll({
      where: { product_id: existingProduct.id },
      attributes: ["id"],
    }).then((skus) => skus.map((sku) => sku.id));

    const incomingSkuIds =
      productData.skus?.map((sku) => sku.id).filter((id) => id) || [];

    // Delete SKUs that are not in the update payload
    const skuIdsToDelete = existingSkuIds.filter(
      (id) => !incomingSkuIds.includes(id)
    );
    if (skuIdsToDelete.length > 0) {
      await ProductSku.destroy({
        where: {
          id: skuIdsToDelete,
        },
      });
    }

    // Handle uploaded files
    if (req.files) {
      Object.keys(req.files).forEach((fieldName) => {
        if (req.files[fieldName] && req.files[fieldName][0]) {
          productData[
            fieldName
          ] = `${process.env.BASE_URL}/uploads/products/${req.files[fieldName][0].filename}`;
        }
      });
    }

    // Update product
    await existingProduct.update(productData);

    // Handle SKUs
    if (Array.isArray(productData.skus)) {
      for (const sku of productData.skus) {
        const { id: skuId, ...skuData } = sku;

        const volume =
          parseFloat(skuData.length || 0) *
            parseFloat(skuData.breadth || 0) *
            parseFloat(skuData.height || 0) ||
          skuData.volume ||
          null;

        const fullSkuData = {
          ...skuData,
          product_id: existingProduct.id,
          volume,
          sku_code:
            skuData.sku_code ||
            `${existingProduct.sku_id}_${skuData.size_id || ""}`,
        };

        if (skuId) {
          await ProductSku.update(fullSkuData, { where: { id: skuId } });
        } else {
          await ProductSku.create({ id: uuidv4(), ...fullSkuData });
        }
      }
    }

    // Fetch updated product with relations
    const updatedProduct = await Product.findByPk(id, {
      include: [
        { model: ProductSku, as: "skus" },
        { model: Store, as: "store", attributes: ["id", "name"] },
        { model: Category, as: "category", attributes: ["id", "name"] },
        {
          model: ProductMedia,
          as: "productMedia",
          where: { is_active: true },
          required: false,
        },
      ],
    });

    return res.json({
      success: true,
      message: "Product updated successfully",
      product: updatedProduct,
    });
  } catch (error) {
    console.error("Update product error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update product",
      error: error.message,
    });
  }
};

// ...existing code...

exports.deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const existingProduct = await Product.findByPk(id);
    if (!existingProduct) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }
    await existingProduct.destroy();
    res.json({ success: true, message: "Product deleted successfully" });
  } catch (error) {
    console.error("Delete product error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete product",
      error: error.message,
    });
  }
};

exports.deleteMultiProducts = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "No product IDs provided" });
    }
    const deletedCount = await Product.destroy({ where: { id: ids } });
    if (deletedCount === 0) {
      return res
        .status(404)
        .json({ success: false, message: "No products found to delete" });
    }
    res.json({
      success: true,
      message: `Deleted ${deletedCount} products successfully`,
    });
  } catch (error) {
    console.error("Delete multiple products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete products",
      error: error.message,
    });
  }
};

exports.getProductsByStore = async (req, res) => {
  try {
    const { store_id } = req.params;
    let { page = 1, limit = 10 } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);
    const offset = (page - 1) * limit;

    const { count, rows: products } = await Product.findAndCountAll({
      where: { store_id },
      limit,
      offset,
      order: [["createdAt", "DESC"]],
      attributes: { include: ["click_count"] },
      include: [
        {
          model: ProductSku,
          as: "skus",
          required: false,
          include: [{ model: Size, as: "size", attributes: ["name"] }]  ,
          attributes: [
            "id",
            "product_id",
            "size_id",
            "selling_price",
            "cost_price",
            "mrp_price",
            "quantity",
            "length",
            "breadth",
            "height",
            "weight",
            "volume",
            "colour",
            "sku_code",
          ],
        },
        {
          model: Store,
          as: "store",
          attributes: ["id", "name"],
          required: false,
        },
        {
          model: Category,
          as: "category",
          attributes: ["id", "name"],
          required: false,
        },
        {
          model: ProductMedia,
          as: "productMedia",
          attributes: ["id", "media_type", "media_url", "media_order"],
          required: false,
        },
      ],
      distinct: true,
    });
const mappedProducts = products.map(p => {
        const data = p.toJSON();
        
        // --- TRANSFORMATION START ---
        if (data.skus && Array.isArray(data.skus)) {
            data.skus = data.skus.map(sku => {
                const sizeName = sku.size ? sku.size.name : null;
                delete sku.size;
                return { ...sku, size_name: sizeName };
            });
        }
        // --- TRANSFORMATION END ---

        return data;
    });
    const productsWithGst = mappedProducts.map((product) =>
      calculateGstForProduct(product)
    );

    res.json({
      success: true,
      message: "Store products retrieved successfully",
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      },
      products: productsWithGst,
    });
  } catch (error) {
    console.error("Get store products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve store products",
      error: error.message,
    });
  }
};

exports.toggleProductStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id);
    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }
    product.is_active = !product.is_active;
    await product.save();

    const productWithGst = calculateGstForProduct(product);
    res.json({
      success: true,
      message: "Product status toggled successfully",
      product: productWithGst,
    });
  } catch (error) {
    console.error("Toggle product status error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to toggle product status",
      error: error.message,
    });
  }
};

exports.toggleProductFeatured = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id);
    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }
    product.is_featured = !product.is_featured;
    await product.save();

    const productWithGst = calculateGstForProduct(product);
    res.json({
      success: true,
      message: "Product featured status toggled successfully",
      product: productWithGst,
    });
  } catch (error) {
    console.error("Toggle product featured error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to toggle product featured status",
      error: error.message,
    });
  }
};

exports.searchProducts = async (req, res) => {
  try {
    const { q = "", page = 1, limit = 20 } = req.query;
    if (!q.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Search query is required" });
    }
    const searchQuery = q.trim();
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Using simple LIKE instead of full-text search for broader compatibility.
    const { count, rows: products } = await Product.findAndCountAll({
      where: { name: { [Op.like]: `%${searchQuery}%` } },
      limit: parseInt(limit),
      offset: offset,
    });

    const productsWithGst = products.map((product) =>
      calculateGstForProduct(product)
    );

    res.json({
      success: true,
      message: "Search completed successfully",
      products: productsWithGst,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error("Search products error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to search products",
      error: error.message,
    });
  }
};

// Your original multer setup is also kept at the end
const multer = require("multer");
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const fs = require("fs");
    const uploadDir = "uploads/products";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname +
        "-" +
        uniqueSuffix +
        "." +
        file.originalname.split(".").pop()
    );
  },
});
exports.upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype.startsWith("image/") ||
      file.mimetype.startsWith("video/")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only image and video files are allowed"), false);
    }
  },
});
exports.exportProducts = async (req, res) => {
  res.status(501).json({
    success: false,
    message: "Export functionality not yet implemented.",
  });
};
exports.bulkUploadProducts = async (req, res) => {
  res.status(501).json({
    success: false,
    message: "Bulk upload functionality not yet implemented.",
  });
};

exports.exportProducts = async (req, res) => {
  try {
    // Main products fetch
    const products = await Product.findAll({
      order: [["createdAt", "DESC"]],
      raw: true,
    });

    // Lookup tables fetch
    const brands = await Brand.findAll({ raw: true });
    const brandLookup = {};
    brands.forEach((b) => (brandLookup[b.id] = b.name));

    const categories = await Category.findAll({ raw: true });
    const categoryLookup = {};
    categories.forEach((c) => (categoryLookup[c.id] = c.name));

    const subcategories = await SubCategory.findAll({ raw: true });
    const subCatLookup = {};
    subcategories.forEach((sc) => (subCatLookup[sc.id] = sc.name));

    const stores = await Store.findAll({ raw: true });
    const storeLookup = {};
    stores.forEach((s) => (storeLookup[s.id] = s.name));

    const rows = products.map((p) => ({
      ID: p.id,
      ProductCode: p.product_code,
      Name: p.name,
      Description: p.description,
      Price: p.selling_price,
      Quantity: p.quantity,
      Category: categoryLookup[p.category_id] ?? "",
      SubCategory: subCatLookup[p.sub_category_id] ?? "",
      Brand: brandLookup[p.brand_id] ?? "",
      Store: storeLookup[p.store_id] ?? "",
      ChildSubCategoryId: p.subcatagory_child_id ?? "",
      CreatedAt: p.createdAt,
    }));

    const csv = stringify(rows, { header: true });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=products_export.csv"
    );
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "CSV export error",
      error: err.message,
    });
  }
};

exports.exportProductsByStore = async (req, res) => {
  try {
    const { store_id } = req.params;
    const products = await Product.findAll({
      where: { store_id },
      order: [["createdAt", "DESC"]],
      raw: true,
    });

    // Repeat lookups here (you can cache for per-request, or share from above function)
    const brands = await Brand.findAll({ raw: true });
    const brandLookup = {};
    brands.forEach((b) => (brandLookup[b.id] = b.name));

    const categories = await Category.findAll({ raw: true });
    const categoryLookup = {};
    categories.forEach((c) => (categoryLookup[c.id] = c.name));

    const subcategories = await SubCategory.findAll({ raw: true });
    const subCatLookup = {};
    subcategories.forEach((sc) => (subCatLookup[sc.id] = sc.name));

    const stores = await Store.findAll({ raw: true });
    const storeLookup = {};
    stores.forEach((s) => (storeLookup[s.id] = s.name));

    const rows = products.map((p) => ({
      ID: p.id,
      ProductCode: p.product_code,
      Name: p.name,
      Description: p.description,
      Price: p.selling_price,
      Quantity: p.quantity,
      Category: categoryLookup[p.category_id] ?? "",
      SubCategory: subCatLookup[p.sub_category_id] ?? "",
      Brand: brandLookup[p.brand_id] ?? "",
      Store: storeLookup[p.store_id] ?? "",
      ChildSubCategoryId: p.subcatagory_child_id ?? "",
      CreatedAt: p.createdAt,
    }));

    const csv = stringify(rows, { header: true });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=products_export_store_${store_id}.csv`
    );
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "CSV export error",
      error: err.message,
    });
  }
};
exports.exportProductsByStore = async (req, res) => {
  try {
    const { store_id } = req.params;
    const products = await Product.findAll({
      where: { store_id },
      order: [["createdAt", "DESC"]],
      raw: true,
    });

    // Lookup tables fetch
    const brands = await Brand.findAll({ raw: true });
    const brandLookup = {};
    brands.forEach((b) => (brandLookup[b.id] = b.name));

    const categories = await Category.findAll({ raw: true });
    const categoryLookup = {};
    categories.forEach((c) => (categoryLookup[c.id] = c.name));

    const subcategories = await SubCategory.findAll({ raw: true });
    const subCatLookup = {};
    subcategories.forEach((sc) => (subCatLookup[sc.id] = sc.name));

    const stores = await Store.findAll({ raw: true });
    const storeLookup = {};
    stores.forEach((s) => (storeLookup[s.id] = s.name));

    const rows = products.map((p) => ({
      ID: p.id,
      ProductCode: p.product_code,
      ASIN: p.amazon_asin,
      Name: p.name,
      Description: p.description,
      SKU_ID: p.sku_id,
      SellingPrice: p.selling_price,
      MRP: p.mrp,
      CostPrice: p.cost_price,
      Quantity: p.quantity,
      PackagingLength: p.packaging_length,
      PackagingBreadth: p.packaging_breadth,
      PackagingHeight: p.packaging_height,
      PackagingWeight: p.packaging_weight,
      GSTPercentage: p.gst_percentage,
      Image1: p.image_1,
      Image2: p.image_2,
      Image3: p.image_3,
      Image4: p.image_4,
      Image5: p.image_5,
      Image6: p.image_6,
      Image7: p.image_7,
      Image8: p.image_8,
      Image9: p.image_9,
      Image10: p.image_10,
      Video1: p.video_1,
      Video2: p.video_2,
      ProductType: p.product_type,
      SizeType: p.size_type,
      Size: p.size,
      Colour: p.colour,
      ReturnExchangeCondition: p.return_exchange_condition,
      Visibility: p.visibility,
      SizeChart: p.size_chart,
      PickupPoint: p.pickup_point,
      HSNCode: p.hsn_code,
      CustomisationID: p.customisation_id,
      AssociatedPixel: p.associated_pixel,
      Attr1Name: p.attr1_attribute_name,
      Attr2Name: p.attr2_attribute_name,
      Attr3Name: p.attr3_attribute_name,
      Attr4Name: p.attr4_attribute_name,
      Attr5Name: p.attr5_attribute_name,
      Collection1: p.collection_1,
      Collection2: p.collection_2,
      Collection3: p.collection_3,
      IsActive: p.is_active,
      IsFeatured: p.is_featured,
      IsHomeProduct: p.is_home_product,
      Rating: p.rating,
      TotalReviews: p.total_reviews,
      TotalSold: p.total_sold,
      Store: storeLookup[p.store_id] ?? "",
      Category: categoryLookup[p.category_id] ?? "",
      SubCategory: subCatLookup[p.sub_category_id] ?? "",
      Brand: brandLookup[p.brand_id] ?? "",
      ChildSubCategoryId: p.subcatagory_child_id ?? "",
      MappedNestedSubcategory: p.mapped_nested_subcategory,
      MetaTitle: p.meta_title,
      MetaDescription: p.meta_description,
      MetaKeywords: p.meta_keywords,
      Slug: p.slug,
      CreatedAt: p.createdAt
        ? new Date(p.createdAt).toISOString().split("T")[0]
        : "",
      UpdatedAt: p.updatedAt
        ? new Date(p.updatedAt).toISOString().split("T")[0]
        : "",
    }));

    const csv = stringify(rows, { header: true });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=products_export_store_${store_id}.csv`
    );
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "CSV export error",
      error: err.message,
    });
  }
};
exports.bulkUpdateProducts = async (req, res) => {
  try {
    const { products } = req.body;

    console.log("BULK UPDATE API CALLED");
    console.log("Received body type:", typeof req.body);
    console.log("Products Array:", Array.isArray(products));
    console.log("Products Count:", products ? products.length : 0);
    console.log("First Product Sample:", products?.[0]);

    if (!products || !Array.isArray(products) || products.length === 0) {
      console.warn("⚠️ No valid products array received!");
      return res
        .status(400)
        .json({ success: false, message: "No products provided" });
    }

    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let notFound = 0;
    const failedRows = [];

    for (const [index, data] of products.entries()) {
      try {
        console.log("-----------------------------------------------------");
        console.log(` Processing Row #${index + 2}`);
        console.log(" Data Received:", data);

        if (!data.id) {
          console.warn(" Missing Product ID");
          failed++;
          failedRows.push({ row: index + 2, error: "Missing product ID" });
          continue;
        }

        console.log(" Looking up Product ID:", data.id);
        const product = await Product.findByPk(data.id);
        console.log(" Product Found?", !!product);

        if (!product) {
          console.warn(" Product not found in DB for ID:", data.id);
          notFound++;
          failedRows.push({ row: index + 2, error: "Product not found" });
          continue;
        }

        // Compare fields to detect changes
        const productData = product.get({ plain: true });

        const updatableFields = [
          "product_code",
          "amazon_asin",
          "name",
          "description",
          "sku_id",
          "selling_price",
          "mrp",
          "cost_price",
          "quantity",
          "packaging_length",
          "packaging_breadth",
          "packaging_height",
          "packaging_weight",
          "gst_percentage",
          "product_type",
          "size_type",
          "size",
          "colour",
          "return_exchange_condition",
          "visibility",
          "is_active",
          "is_featured",
          "is_home_product",
          "meta_title",
          "meta_description",
          "meta_keywords",
          "slug",
          "store_id",
          "category_id",
          "sub_category_id",
          "subcatagory_child_id",
          "brand",
          "hsn_code",
          "customisation_id",
          "associated_pixel",
          "attr1name",
          "attr2name",
          "attr3name",
          "attr4name",
          "attr5name",
          "collection1",
          "collection2",
          "collection3",
          "pickup_point",
        ];

        const changes = {};
        let hasChanges = false;

        for (const key of updatableFields) {
          if (data[key] !== undefined && data[key] != productData[key]) {
            changes[key] = data[key];
            hasChanges = true;
          }
        }

        if (!hasChanges) {
          console.log("⏩ No changes detected — skipping update for this row.");
          skipped++;
          continue;
        }

        console.log("🛠️ Changes to apply:", changes);

        await product.update(changes);
        console.log(" Product updated successfully!");
        updated++;
      } catch (err) {
        console.error("💥 Error updating row:", index + 2, err);
        failed++;
        failedRows.push({ row: index + 2, error: err.message });
      }
    }

    console.log(" BULK UPDATE FINISHED");
    console.log(
      `📊 Summary → Updated: ${updated}, Skipped: ${skipped}, Failed: ${failed}, Not Found: ${notFound}`
    );

    return res.status(200).json({
      success: true,
      updated,
      skipped,
      failed,
      notFound,
      failedRows,
      message: `Bulk update finished: ${updated} updated, ${skipped} skipped, ${failed} failed, ${notFound} not found.`,
    });
  } catch (error) {
    console.error("💣 Fatal Bulk Update Error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Server error", error: error.message });
  }
};

exports.exportProduct = async (req, res) => {
  try {
    // ⚡ Fetch all products directly (no includes)
    const products = await Product.findAll({
      raw: true,
      order: [["createdAt", "DESC"]],
    });

    // Lookup tables
    const brands = await Brand.findAll({ raw: true });
    const brandLookup = {};
    brands.forEach((b) => (brandLookup[b.id] = b.name));

    const categories = await Category.findAll({ raw: true });
    const categoryLookup = {};
    categories.forEach((c) => (categoryLookup[c.id] = c.name));

    const subcategories = await SubCategory.findAll({ raw: true });
    const subCatLookup = {};
    subcategories.forEach((sc) => (subCatLookup[sc.id] = sc.name));

    const stores = await Store.findAll({ raw: true });
    const storeLookup = {};
    stores.forEach((s) => (storeLookup[s.id] = s.name));

    // Create CSV rows
    const rows = products.map((p) => ({
      ID: p.id,
      ProductCode: p.product_code,
      ASIN: p.amazon_asin,
      Name: p.name,
      Description: p.description,
      SKU_ID: p.sku_id,
      SellingPrice: p.selling_price,
      MRP: p.mrp,
      CostPrice: p.cost_price,
      Quantity: p.quantity,
      PackagingLength: p.packaging_length,
      PackagingBreadth: p.packaging_breadth,
      PackagingHeight: p.packaging_height,
      PackagingWeight: p.packaging_weight,
      GSTPercentage: p.gst_percentage,
      Image1: p.image_1,
      Image2: p.image_2,
      Image3: p.image_3,
      Image4: p.image_4,
      Image5: p.image_5,
      Image6: p.image_6,
      Image7: p.image_7,
      Image8: p.image_8,
      Image9: p.image_9,
      Image10: p.image_10,
      Video1: p.video_1,
      Video2: p.video_2,
      ProductType: p.product_type,
      SizeType: p.size_type,
      Size: p.size,
      Colour: p.colour,
      ReturnExchangeCondition: p.return_exchange_condition,
      Visibility: p.visibility,
      SizeChart: p.size_chart,
      PickupPoint: p.pickup_point,
      HSNCode: p.hsn_code,
      CustomisationID: p.customisation_id,
      AssociatedPixel: p.associated_pixel,
      Attr1Name: p.attr1_attribute_name,
      Attr2Name: p.attr2_attribute_name,
      Attr3Name: p.attr3_attribute_name,
      Attr4Name: p.attr4_attribute_name,
      Attr5Name: p.attr5_attribute_name,
      Collection1: p.collection_1,
      Collection2: p.collection_2,
      Collection3: p.collection_3,
      IsActive: p.is_active,
      IsFeatured: p.is_featured,
      IsHomeProduct: p.is_home_product,
      Rating: p.rating,
      TotalReviews: p.total_reviews,
      TotalSold: p.total_sold,
      Store: storeLookup[p.store_id] ?? "",
      Category: categoryLookup[p.category_id] ?? "",
      SubCategory: subCatLookup[p.sub_category_id] ?? "",
      Brand: brandLookup[p.brand_id] ?? "",
      ChildSubCategoryId: p.subcatagory_child_id ?? "",
      MappedNestedSubcategory: p.mapped_nested_subcategory,
      MetaTitle: p.meta_title,
      MetaDescription: p.meta_description,
      MetaKeywords: p.meta_keywords,
      Slug: p.slug,
      CreatedAt: p.createdAt
        ? new Date(p.createdAt).toISOString().split("T")[0]
        : "",
      UpdatedAt: p.updatedAt
        ? new Date(p.updatedAt).toISOString().split("T")[0]
        : "",
    }));

    // Send CSV
    const csv = stringify(rows, { header: true });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=products_export.csv"
    );
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "CSV export error",
      error: err.message,
    });
  }
};

exports.productClick = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Product ID is required",
      });
    }
    const [affectedRows] = await Product.increment("click_count", {
      by: 1,
      where: { id },
    });
    if (affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }
    return res.json({
      success: true,
      message: "Click count updated successfully",
    });
  } catch (error) {
    console.error("Error in productClick:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
