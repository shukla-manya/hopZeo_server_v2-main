const db = require("../models");
const { v4: uuidv4 } = require("uuid");
const {
  Order,
  Product,
  Store,
  User,
  OrderItem,
  SellerRemittance,
} = require("../models");
const path = require("path");
const PDFDocument = require("pdfkit");
const { sequelize } = require("../config/database");
const fs = require("fs");
const puppeteer = require("puppeteer");
const Handlebars = require("handlebars");
const axios = require("axios");
const bwipjs = require("bwip-js");
const { updateWalletOnOrderCreate } = require("../utils/vendorWalletHelper");
const { calculateGST } = require("../utils/gstHelper");
const Warehouse = require("../models/Warehouse");
const { calculateDeliveryAmount } = require("../utils/courierCaluculator");
const { fetchShiprocketToken } = require("../utils/shiprocketAuth");
const { Parser } = require("json2csv");
const { Op } = require("sequelize");
const {
  fetchShiprocketServiceability,
  cancelShiprocketOrder,
} = require("../utils/shiprocketServiceability");
function getBase64FromLocalUrl(localUrl) {
  try {
    if (!localUrl) {
      console.warn("getBase64FromLocalUrl: No localUrl provided.");
      return "";
    }

    // Construct the absolute path from the project root
    // __dirname is 'controllers', so we go '..' to the root
    const absolutePath = path.join(__dirname, "..", localUrl);

    // Check if file exists
    if (!fs.existsSync(absolutePath)) {
      console.warn(`File not found for Base64 conversion: ${absolutePath}`);
      return "";
    }

    // Read the file synchronously
    const fileBuffer = fs.readFileSync(absolutePath);

    // Determine MIME type from extension
    const ext = path.extname(localUrl).toLowerCase();
    let mimeType = "image/png"; // default
    if (ext === ".jpg" || ext === ".jpeg") {
      mimeType = "image/jpeg";
    } else if (ext === ".gif") {
      mimeType = "image/gif";
    } else if (ext === ".webp") {
      mimeType = "image/webp";
    }

    // Convert to Base64 data URI
    return `data:${mimeType};base64,${fileBuffer.toString("base64")}`;
  } catch (error) {
    console.error(
      `Error converting image to Base64 (${localUrl}):`,
      error.message
    );
    return ""; // Return empty string on error
  }
}
/**
 * Creates new orders based on a multi-vendor cart.
 */
const getOrCreateVendorWallet = async (vendorId, transaction) => {
  let wallet = await db.VendorWallet.findOne({
    where: { vendor_id: vendorId },
    transaction,
  });
  if (!wallet) {
    wallet = await db.VendorWallet.create(
      { vendor_id: vendorId },
      { transaction }
    );
  }
  return wallet;
};
async function createShipmentInShiprocket(
  orderData,
  storeData,
  warehouseData,
  customer,
  delivery_amount
) {
  console.log("order Data", orderData);
  try {
    // Normalize addresses (handle double-stringified)
    let shippingAddress =
      orderData.shippingAddress || orderData.shipping_address || {};
    if (typeof shippingAddress === "string") {
      try {
        shippingAddress = JSON.parse(shippingAddress);
        if (typeof shippingAddress === "string") {
          shippingAddress = JSON.parse(shippingAddress);
        }
      } catch (e) {
        console.warn(
          "createShipmentInShiprocket: failed to parse shippingAddress",
          e
        );
        shippingAddress = {};
      }
    }

    let billingAddress =
      orderData.billingAddress || orderData.billing_address || {};
    if (typeof billingAddress === "string") {
      try {
        billingAddress = JSON.parse(billingAddress || "{}");
      } catch (e) {
        billingAddress = {};
      }
    }

    // Normalise keys inside addresses (some payloads use postalCode/pincode)
    const pick = (obj, keys) => {
      if (!obj || typeof obj !== "object") return {};
      const out = {};
      keys.forEach((k) => {
        if (k in obj) out[k] = obj[k];
      });
      return out;
    };

    // Helper fallbacks
    const fullNameFromCustomer = `${customer?.first_name || ""} ${
      customer?.last_name || ""
    }`.trim();

    const billName =
      billingAddress.name ||
      billingAddress.customer_name ||
      shippingAddress.name ||
      shippingAddress.customer_name ||
      fullNameFromCustomer ||
      storeData?.name ||
      "Customer";
    const billLastName = billingAddress.last_name || billingAddress.lname || "";
    const billPhone =
      billingAddress.phone ||
      billingAddress.mobile ||
      shippingAddress.phone ||
      customer?.phone ||
      storeData?.phone ||
      "";
    const billEmail =
      billingAddress.email || shippingAddress.email || customer?.email || "";
    const billAddress1 =
      billingAddress.addressLine1 ||
      billingAddress.address ||
      shippingAddress.addressLine1 ||
      shippingAddress.address ||
      storeData?.address ||
      "";
    const billAddress2 =
      billingAddress.addressLine2 || shippingAddress.addressLine2 || "";
    const billCity =
      billingAddress.city || shippingAddress.city || storeData?.city || "";
    const billPincode =
      billingAddress.postalCode ||
      billingAddress.pincode ||
      shippingAddress.postalCode ||
      shippingAddress.pincode ||
      storeData?.postal_code ||
      "";
    const billState =
      billingAddress.state || shippingAddress.state || storeData?.state || "";
    const billCountry =
      billingAddress.country || shippingAddress.country || "India";

    // Shipping fields (use shipping if present, else fallback to billing)
    const shipName =
      shippingAddress.name || shippingAddress.customer_name || billName;
    const shipLastName =
      shippingAddress.last_name || shippingAddress.lname || billLastName || "";
    const shipPhone =
      shippingAddress.phone ||
      shippingAddress.mobile ||
      billPhone ||
      customer?.phone ||
      "";
    const shipEmail = shippingAddress.email || billEmail || "";
    const shipAddress1 =
      shippingAddress.addressLine1 || shippingAddress.address || billAddress1;
    const shipAddress2 = shippingAddress.addressLine2 || billAddress2;
    const shipCity = shippingAddress.city || billCity;
    const shipPincode =
      shippingAddress.postalCode || shippingAddress.pincode || billPincode;
    const shipState = shippingAddress.state || billState;
    const shipCountry = shippingAddress.country || billCountry;

    // shipping_is_billing can be boolean or string; coerce to boolean
    const shippingIsBillingRaw =
      orderData.shipping_is_billing !== undefined
        ? orderData.shipping_is_billing
        : orderData.shippingIsBilling !== undefined
        ? orderData.shippingIsBilling
        : false;
    const shipping_is_billing =
      typeof shippingIsBillingRaw === "boolean"
        ? shippingIsBillingRaw
        : String(shippingIsBillingRaw).toLowerCase() === "true";

    // Obtain token (env token allowed as fallback)
    let token = process.env.SHIPROCKET_API_TOKEN || null;
    const looksLikeJWT = (t) =>
      typeof t === "string" && t.split(".").length === 3;
    if (!looksLikeJWT(token)) {
      token = await fetchShiprocketToken();
      if (!looksLikeJWT(token)) {
        console.warn(
          "SHIPROCKET token not found as JWT in env and fetchShiprocketToken failed to return a JWT."
        );
      }
    }

    const baseUrl =
      process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in";

    // Build order_id and date
    const orderId =
      orderData.orderNumber ||
      orderData.order_id ||
      orderData.id ||
      `ORD-${Date.now()}`;
    const orderDate =
      orderData.order_date || orderData.orderDate || new Date().toISOString();

    // Map items — keep names exactly as working payload (units, selling_price, etc.)
    const orderItems = (
      orderData.order_items ||
      orderData.orderItems ||
      orderData.items ||
      []
    ).map((i) => {
      return {
        name: i.name || i.productName || "",
        sku:
          i.sku ||
          i.sku_id ||
          i.product_sku ||
          i.productSku ||
          (i.productId ? String(i.productId) : ""),
        units: Number(i.units || i.quantity || i.count || 1),
        selling_price: Number(
          i.selling_price || i.sellingPrice || i.unitPrice || i.price || 0
        ),
        discount: Number(i.discount || i.discountAmount || 0),
        tax: Number(i.tax || i.taxAmount || 0),
        hsn: i.hsn || "",
      };
    });

    // Build payload matching the working example
    const payload = {
      order_id: String(orderId),
      order_date: orderDate,
      pickup_location: orderData?.store?.slug,
      comment: orderData.comment || orderData.notes || "",
      reseller_name: storeData?.name || "",
      company_name: storeData?.name || "",
      billing_customer_name: billName,
      billing_last_name: billLastName || "",
      billing_address: billAddress1,
      billing_address_2: billAddress2,
      billing_isd_code: billingAddress.isd_code || "",
      billing_city: billCity,
      billing_pincode: String(billPincode || ""),
      billing_state: billState,
      billing_country: billCountry,
      billing_email: billEmail || "",
      billing_phone: String(billPhone || ""),
      billing_alternate_phone: billingAddress.alternate_phone || "",

      shipping_is_billing: Boolean(shipping_is_billing),
      shipping_customer_name: shipName,
      shipping_last_name: shipLastName || "",
      shipping_address: shipAddress1,
      shipping_address_2: shipAddress2,
      shipping_city: shipCity,
      shipping_pincode: String(shipPincode || ""),
      shipping_country: shipCountry,
      shipping_state: shipState,
      shipping_email: shipEmail || "",
      shipping_phone: String(shipPhone || ""),

      order_items: orderItems,
      payment_method: (
        orderData.payment_method ||
        orderData.paymentMethod ||
        orderData.paymentMethodType ||
        orderData.payment_method_type ||
        ""
      ).toString(),
      shipping_charges: 0,
      // Number(
      //   delivery_amount ||
      //     orderData.shipping_charges ||
      //     orderData.shipping_charges ||
      //     orderData.shippingAmount ||
      //     orderData.shipping_amount ||
      //     0
      // )
      giftwrap_charges: Number(orderData.giftwrap_charges || 0),
      transaction_charges: Number(orderData.transaction_charges || 0),
      total_discount: Number(
        orderData.total_discount || orderData.discount_amount || 0
      ),
      sub_total: Number(orderData.sub_total || orderData.subtotal || 0),
      length: Number(orderData.length > 0 ? orderData.length : 1),
      breadth: Number(orderData.breadth > 0 ? orderData.breadth : 1),
      height: Number(orderData.height > 0 ? orderData.height : 1),
      weight: Number(orderData.weight > 0 ? orderData.weight : 1),
      ewaybill_no: orderData.ewaybill_no || "",
      customer_gstin: orderData.customer_gstin || storeData?.gst_number || "",
      invoice_number: orderData.invoice_number || orderData.invoiceNumber || "",
      order_type: "NON ESSENTIALS",
    };

    // Fallback copying if one side missing
    if (
      (!payload.billing_address ||
        !payload.billing_pincode ||
        !payload.billing_city) &&
      payload.shipping_address &&
      payload.shipping_pincode &&
      payload.shipping_city
    ) {
      payload.billing_address =
        payload.billing_address || payload.shipping_address;
      payload.billing_pincode =
        payload.billing_pincode || payload.shipping_pincode;
      payload.billing_city = payload.billing_city || payload.shipping_city;
      payload.billing_state = payload.billing_state || payload.shipping_state;
      payload.billing_country =
        payload.billing_country || payload.shipping_country;
      payload.billing_phone = payload.billing_phone || payload.shipping_phone;
      payload.billing_email = payload.billing_email || payload.shipping_email;
    }

    if (
      (!payload.shipping_address ||
        !payload.shipping_pincode ||
        !payload.shipping_city) &&
      payload.billing_address &&
      payload.billing_pincode &&
      payload.billing_city
    ) {
      payload.shipping_address =
        payload.shipping_address || payload.billing_address;
      payload.shipping_pincode =
        payload.shipping_pincode || payload.billing_pincode;
      payload.shipping_city = payload.shipping_city || payload.billing_city;
      payload.shipping_state = payload.shipping_state || payload.billing_state;
      payload.shipping_country =
        payload.shipping_country || payload.billing_country;
      payload.shipping_phone = payload.shipping_phone || payload.billing_phone;
      payload.shipping_email = payload.shipping_email || payload.billing_email;
      payload.shipping_is_billing = true;
    }

    // Final validation required by Shiprocket
    const missing = [];
    if (
      !payload.billing_address ||
      String(payload.billing_address).trim() === ""
    )
      missing.push("billing_address");
    if (
      !payload.billing_pincode ||
      String(payload.billing_pincode).trim() === ""
    )
      missing.push("billing_pincode");
    if (!payload.billing_city || String(payload.billing_city).trim() === "")
      missing.push("billing_city");
    if (
      !payload.shipping_address ||
      String(payload.shipping_address).trim() === ""
    )
      missing.push("shipping_address");
    if (
      !payload.shipping_pincode ||
      String(payload.shipping_pincode).trim() === ""
    )
      missing.push("shipping_pincode");
    if (!payload.shipping_city || String(payload.shipping_city).trim() === "")
      missing.push("shipping_city");

    if (missing.length) {
      console.error(
        "Shiprocket payload missing required fields, aborting request:",
        missing,
        payload
      );
      return { error: "missing_address_fields", missing, payload };
    }

    console.log("Shiprocket payload:", payload);

    const url = `${baseUrl}/v1/external/orders/create/adhoc`;
    const resp = await axios.post(url, payload, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      timeout: 20000,
    });

    console.log("Shiprocket response:", resp.data);
    return resp.data;
  } catch (err) {
    console.error(
      "Shiprocket error:",
      err.response?.data || err.message || err
    );
    return err.response?.data || { error: err.message || err };
  }
}

exports.createOrder = async (req, res) => {
  const t = await db.sequelize.transaction();
  try {
    let {
      items,
      shipping_address,
      billing_address,
      paymentMethod,
      notes,
      discount_amount,
    } = req.body;
    const userId = req.user.id;

    // Parse items if sent as JSON string (FormData)
    if (typeof items === "string") {
      try {
        items = JSON.parse(items);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: "Invalid items format",
        });
      }
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Order items are missing or invalid.",
      });
    }
    if (!shipping_address || !shipping_address.postalCode) {
      return res.status(400).json({
        success: false,
        message: 'A valid shipping address with "postalCode" is required.',
      });
    }
    if (!paymentMethod) {
      return res
        .status(400)
        .json({ success: false, message: "A payment method is required." });
    }

    const ordersByStore = items.reduce((acc, item) => {
      if (!item.store_id)
        throw new Error(`Product ${item.product_id} is missing a store_id.`);
      if (!acc[item.store_id]) acc[item.store_id] = [];
      acc[item.store_id].push(item);
      return acc;
    }, {});

    const createdOrders = [];

    for (const storeId in ordersByStore) {
      const storeItems = ordersByStore[storeId];

      let totalTaxableValue = 0;
      let totalTaxAmount = 0;
      const orderItemsToCreate = [];
      const store = await db.Store.findByPk(storeId, { transaction: t });
      if (!store || !store.postal_code) {
        throw new Error(
          `Store with ID ${storeId} not found or is missing a PIN code.`
        );
      }

      for (const item of storeItems) {
        const product = await db.Product.findByPk(item.product_id, {
          transaction: t,
        });

        if (!product) {
          throw new Error(`Product with ID ${item.product_id} not found.`);
        }
        if (product.quantity < item.quantity) {
          throw new Error(`The product "${product.name}" is out of stock.`);
        }

        const sellingPriceTotal = product.selling_price * item.quantity;
        const gstRate = parseFloat(product.gst_percentage || 0);

        const gstResult = await calculateGST(
          sellingPriceTotal,
          gstRate,
          shipping_address.postalCode,
          store.postal_code
        );

        const itemTaxAmount = gstResult.cgst + gstResult.sgst + gstResult.igst;

        totalTaxableValue += sellingPriceTotal;
        totalTaxAmount += itemTaxAmount;

        // Handle SKU - either find by sku_code or create from skus array
        let skuId = null;

        // First, check if sku_code is provided directly in the item
        if (item.sku_code) {
          const existingSku = await db.ProductSku.findOne({
            where: { sku_code: item.sku_code },
            transaction: t,
          });
          if (existingSku) {
            skuId = existingSku.id;
          } else {
            throw new Error(`SKU with code "${item.sku_code}" not found.`);
          }
        }
        // Otherwise, check if skus array is provided (full SKU data)
        else if (
          item.skus &&
          Array.isArray(item.skus) &&
          item.skus.length > 0
        ) {
          // Create SKU and get the ID
          const sku = item.skus[0]; // Take first SKU from the item
          const skuRow = {
            id: uuidv4(),
            product_id: item.product_id,
            size_id: sku.size_id || null,
            selling_price:
              sku.selling_price ?? sku.sellingprice ?? product.selling_price,
            cost_price: sku.cost_price ?? sku.costprice ?? product.cost_price,
            mrp_price: sku.mrp_price ?? sku.mrp ?? sku.mrpprice ?? product.mrp,
            quantity: sku.quantity ?? item.quantity,
            length: sku.length ?? null,
            breadth: sku.breadth ?? sku.width ?? null,
            height: sku.height ?? null,
            weight: sku.weight ?? null,
            volume: sku.volume ?? null,
            colour: sku.colour ?? sku.color ?? null,
            sku_code:
              sku.sku_code ||
              `${product.sku_id || product.product_code}_${sku.size_id || ""}`,
          };
          const createdSku = await db.ProductSku.create(skuRow, {
            transaction: t,
          });
          skuId = createdSku.id;
        }

        orderItemsToCreate.push({
          id: uuidv4(),
          productId: item.product_id,
          storeId: storeId,
          productName: product.name,
          quantity: item.quantity,
          unitPrice: product.selling_price,
          totalPrice: sellingPriceTotal,
          taxAmount: itemTaxAmount,
          cgst: gstResult.cgst,
          sgst: gstResult.sgst,
          igst: gstResult.igst,
          skuId: skuId, // SKU ID if found or created
        });

        product.quantity -= item.quantity;
        await product.save({ transaction: t });
      }

      const subtotal = totalTaxableValue;
      const taxAmount = totalTaxAmount;
      const commissionAmount = 0;
      const shippingAmount = 50.0;
      const totalAmount = subtotal + taxAmount;
      const orderStatus =
        paymentMethod.toUpperCase() === "COD" ? "confirmed" : "pending";

      const newOrder = await db.Order.create(
        {
          id: uuidv4(),
          orderNumber: `ORD-${Date.now()}-${storeId.slice(0, 4)}`,
          customerId: userId,
          storeId,
          status: orderStatus,
          paymentStatus: "pending",
          paymentMethod,
          subtotal,
          taxAmount,
          shippingAmount,
          discount_amount: discount_amount || 0,
          totalAmount,
          commissionAmount,
          shippingAddress: shipping_address,
          billingAddress: billing_address,
          notes: notes,
        },
        { transaction: t }
      );

      const finalOrderItems = orderItemsToCreate.map((orderItem) => ({
        ...orderItem,
        orderId: newOrder.id,
      }));
      await db.OrderItem.bulkCreate(finalOrderItems, { transaction: t });

      // Build include array for order fetching
      const includeArray = [
        {
          model: db.OrderItem,
          as: "items",
        },
      ];

      // Check if any item has SKU data (either sku_code or skus array)
      const hasSkus = storeItems.some(
        (item) =>
          item.sku_code ||
          (item.skus && Array.isArray(item.skus) && item.skus.length > 0)
      );

      // Include ProductSku details if SKUs were provided
      if (hasSkus) {
        includeArray[0].include = [
          {
            model: db.ProductSku,
            as: "sku",
            attributes: ["sku_code"],
            required: false,
          },
        ];
      }

      const completeOrder = await db.Order.findByPk(newOrder.id, {
        include: includeArray,
        transaction: t,
      });

      createdOrders.push(completeOrder);
    }

    await t.commit();

    // Flatten SKU response - convert sku object to just sku_code string
    const flattenedOrders = createdOrders.map((order) => {
      const orderData = order.toJSON ? order.toJSON() : order;
      if (orderData.items && Array.isArray(orderData.items)) {
        orderData.items = orderData.items.map((item) => ({
          ...item,
          sku_code: item.sku ? item.sku.sku_code : null,
          sku: undefined, // Remove the nested sku object
        }));
      }
      return orderData;
    });

    res.status(201).json({
      success: true,
      message: "Orders created successfully.",
      data: flattenedOrders,
    });
  } catch (error) {
    await t.rollback();
    console.error("Error creating order:", error);
    res.status(500).json({
      success: false,
      message: "An internal server error occurred while creating the order.",
      error: error.message,
    });
  }
};

exports.getMyOrders = async (req, res) => {
  try {
    const orders = await db.Order.findAll({
      where: { customerId: req.user.id },
      include: [
        {
          model: db.OrderItem,
          as: "items",
          include: [
            { model: db.Product, as: "product" },
            {
              model: db.ProductSku,
              as: "sku",
              attributes: [
                "id",
                "sku_code",
                "size_id",
                "selling_price",
                "cost_price",
                "mrp_price",
                "quantity",
                "colour",
              ],
              include: [
                {
                  model: db.Size,
                  as: "size",
                  attributes: ["id", "name"],
                  required: false,
                },
                {
                  model: db.Colour,
                  as: "colourDetails",
                  attributes: ["id", "name", "code"],
                  required: false,
                },
              ],
              required: false,
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    res.status(200).json({ success: true, count: orders.length, data: orders });
  } catch (error) {
    console.error("Fetching Orders Failed!", error);
    res
      .status(500)
      .json({ success: false, message: "Failed to retrieve your orders." });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const order = await db.Order.findOne({
      where: { id: req.params.id },
      include: [
        {
          model: db.User,
          as: "customer",
          attributes: ["id", "first_name", "last_name", "email", "phone"],
        },
        {
          model: db.Store,
          as: "store",
          attributes: [
            "id",
            "name",
            "slug",
            "email",
            "phone",
            "address",
            "postal_code",
          ],
        },
        {
          model: db.OrderItem,
          as: "items",
          include: [
            {
              model: db.Product,
              as: "product",
              attributes: [
                "id",
                "name",
                "slug",
                "selling_price",
                "mrp",
                "image_1",
                "product_type",
                "colour",
                "size",
                "packaging_length",
                "packaging_breadth",
                "packaging_height",
                "packaging_weight",
              ],
            },
            {
              model: db.ProductSku,
              as: "sku",
              attributes: [
                "id",
                "sku_code",
                "size_id",
                "selling_price",
                "cost_price",
                "mrp_price",
                "quantity",
                "colour",
              ],
              include: [
                {
                  model: db.Size,
                  as: "size",
                  attributes: ["id", "name"],
                  required: false,
                },
                {
                  model: db.Colour,
                  as: "colourDetails",
                  attributes: ["id", "name", "code"],
                  required: false,
                },
              ],
              required: false,
            },
          ],
        },
      ],
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const itemsWithSku = order.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      product: item.product
        ? {
            id: item.product.id,
            name: item.product.name,
            slug: item.product.slug,
            sellingPrice: item.product.selling_price,
            mrp: item.product.mrp,
            image: item.product.image_1,
            type: item.product.product_type,
            colour: item.product.colour,
            size: item.product.size,
            packagingLength: item.product.packaging_length || 0,
            packagingBreadth: item.product.packaging_breadth || 0,
            packagingHeight: item.product.packaging_height || 0,
            packagingWeight: item.product.packaging_weight || 0,
            sku: item.sku || null,
          }
        : null,
    }));

    const response = {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      orderType: order.orderType,
      shiprocketOrderId: order.shiprocketOrderId || null,
      shiprocketShipmentId: order.shiprocketShipmentId || null,
      payment: {
        status: order.paymentStatus,
        method: order.paymentMethod,
        totalAmount: order.totalAmount,
        subtotal: order.subtotal,
        tax: order.taxAmount,
        shipping: order.shippingAmount,
        discount: order.discountAmount,
        currency: order.currency,
      },
      customer: order.customer
        ? {
            id: order.customer.id,
            firstName: order.customer.first_name,
            lastName: order.customer.last_name,
            email: order.customer.email,
            phone: order.customer.phone,
          }
        : null,
      store: order.store
        ? {
            id: order.store.id,
            name: order.store.name,
            slug: order.store.slug,
            email: order.store.email,
            phone: order.store.phone,
            address: order.store.address,
            postalCode: order.store.postal_code,
          }
        : null,
      shippingAddress: JSON.parse(order.shippingAddress || "{}"),
      billingAddress: JSON.parse(order.billingAddress || "{}"),
      items: order.items.map((item) => ({
        id: item.id,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        product: item.product
          ? {
              id: item.product.id,
              name: item.product.name,
              slug: item.product.slug,
              sellingPrice: item.product.selling_price,
              mrp: item.product.mrp,
              image: item.product.image_1,
              type: item.product.product_type,
              colour: item.product.colour,
              size: item.product.size,
              packagingLength: item.product.packaging_length || 0,
              packagingBreadth: item.product.packaging_breadth || 0,
              packagingHeight: item.product.packaging_height || 0,
              packagingWeight: item.product.packaging_weight || 0,
              sku: item.sku || null,
            }
          : null,
      })),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };

    res.status(200).json({ success: true, data: response });
  } catch (error) {
    console.error(`Fetching Order ${req.params.id} Failed!`, error);
    res
      .status(500)
      .json({ success: false, message: "Failed to retrieve the order." });
  }
};

exports.cancelOrder = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { orderId } = req.params;

    // --------------------------------------------------
    // 1️⃣ FETCH ORDER
    // --------------------------------------------------
    const order = await Order.findByPk(orderId, { transaction: t });
    if (!order) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (["completed", "cancelled"].includes(order.status)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "Order cannot be cancelled now",
      });
    }

    // --------------------------------------------------
    // 2️⃣ CANCEL IN SHIPROCKET (FIRST)
    // --------------------------------------------------
    if (order.shiprocketOrderId) {
      console.log(`🔴 Cancelling Shiprocket order: ${order.shiprocketOrderId}`);

      const cancelResp = await cancelShiprocketOrder(order.shiprocketOrderId);

      if (cancelResp?.error || cancelResp?.status === 0) {
        console.error("❌ Shiprocket cancel failed:", cancelResp);
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Failed to cancel order in Shiprocket",
          shiprocket: cancelResp,
        });
      }

      console.log("✅ Shiprocket order cancelled");
    } else {
      console.log("ℹ️ No Shiprocket order, cancelling locally only");
    }

    // --------------------------------------------------
    // 3️⃣ WALLET REVERSAL
    // --------------------------------------------------
    const store = await Store.findByPk(order.storeId, { transaction: t });
    if (!store) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Store not found" });
    }

    const wallet = await getOrCreateVendorWallet(store.owner_id, t);

    const totalAmount = Number(order.totalAmount || 0);
    const tax = Number(order.taxAmount || 0);
    const commission = Number(order.commissionAmount || 0);

    const vendorEarning = totalAmount - tax - commission;

    wallet.pending_amount = Math.max(
      0,
      Number(wallet.pending_amount || 0) - vendorEarning
    );

    wallet.total_tax = Math.max(0, Number(wallet.total_tax || 0) - tax);

    await wallet.save({ transaction: t });

    // --------------------------------------------------
    // 4️⃣ RESTOCK PRODUCTS
    // --------------------------------------------------
    const orderItems = await db.OrderItem.findAll({
      where: { orderId: order.id },
      transaction: t,
    });

    for (const item of orderItems) {
      await db.Product.increment(
        { quantity: item.quantity },
        { where: { id: item.productId }, transaction: t }
      );
    }

    // --------------------------------------------------
    // 5️⃣ UPDATE LOCAL ORDER
    // --------------------------------------------------
    order.status = "cancelled";
    await order.save({ transaction: t });

    await t.commit();

    return res.status(200).json({
      success: true,
      message:
        "Order cancelled successfully (Shiprocket + Wallet + Stock updated)",
    });
  } catch (error) {
    console.error("Cancel order error:", error);
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Failed to cancel order",
      error: error.message,
    });
  }
};

exports.getOrderList = async (req, res) => {
  try {
    const { status } = req.query;
    let page = parseInt(req.query.page || "1", 10);
    let limit = parseInt(req.query.limit || "10", 10);

    page = isNaN(page) || page < 1 ? 1 : page;
    limit = isNaN(limit) || limit < 1 ? 10 : limit;

    const offset = (page - 1) * limit;

    const whereClause = {};
    if (status && status !== "all") {
      whereClause.status = status;
    }

    const { count: totalOrders, rows: orders } = await db.Order.findAndCountAll(
      {
        where: whereClause,
        include: [
          {
            model: db.OrderItem,
            as: "items",
            attributes: [
              "id",
              "product_id",
              "product_name",
              "quantity",
              "unit_price",
              "total_price",
              "store_id",
              "variant_id",
            ],
          },
          {
            model: db.Store,
            as: "store",
            attributes: [
              "id",
              "name",
              "slug",
              "phone",
              "email",
              "address",
              "rating",
              "total_orders",
            ],
          },
          {
            model: db.User,
            as: "customer",
            attributes: [
              "id",
              "email",
              "first_name",
              "last_name",
              "phone",
              "address",
            ],
          },
        ],
        order: [["created_at", "DESC"]],
        offset,
        limit: parseInt(limit),
      }
    );

    const statuses = [
      "pending",
      "confirmed",
      "packaging",
      "out_for_delivery",
      "delivered",
      "returned",
      "failed",
      "cancelled",
    ];

    const counts = {};

    await Promise.all(
      statuses.map(async (status) => {
        counts[status] = await db.Order.count({ where: { status } });
      })
    );

    counts["All"] = Object.values(counts).reduce(
      (sum, value) => sum + value,
      0
    );

    return res.json({
      status: 200,
      success: true,
      message: "Orders fetched successfully",
      data: orders,
      pagination: {
        totalOrders,
        totalPages: Math.ceil(totalOrders / limit),
        currentPage: parseInt(page),
        pageSize: parseInt(limit),
      },
      counts,
    });
  } catch (error) {
    console.error("Error fetching orders:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      stack: error.stack,
    });
  }
};

exports.updateOrder = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { status, address, notes, tracking_number } = req.body;

    const order = await Order.findByPk(id, {
      transaction: t,
      include: [
        { model: User, as: "customer" },
        { model: Store, as: "store" },
        { model: OrderItem, as: "items" },
      ],
    });

    if (!order) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    const prevStatus = order.status;

    // pre-delivery with new "print"
    const preDelivery = [
      "pending",
      "confirmed",
      "print",
      "packaging",
      "out_for_delivery",
    ];
    const deliveredSet = ["delivered"];
    const postDelivery = ["returned", "failed", "cancelled"];
    const allowedStatuses = [...preDelivery, ...deliveredSet, ...postDelivery];

    // ----------------------------------------------------
    if (status === "delivered" && prevStatus !== "delivered") {
      const { Op } = require("sequelize");

      // 1️⃣ Determine phase window
      const now = new Date();
      const day = now.getDay();

      let phaseStart, phaseEnd;

      if (day >= 1 && day <= 4) {
        const monday = new Date(now);
        monday.setDate(now.getDate() - (day - 1));
        const thursday = new Date(monday);
        thursday.setDate(monday.getDate() + 3);

        phaseStart = monday;
        phaseEnd = thursday;
      } else {
        const friday = new Date(now);
        friday.setDate(now.getDate() - ((day === 0 ? 7 : day) - 5));
        const sunday = new Date(friday);
        sunday.setDate(friday.getDate() + 2);

        phaseStart = friday;
        phaseEnd = sunday;
      }

      phaseStart.setHours(0, 0, 0, 0);
      phaseEnd.setHours(23, 59, 59, 999);

      // 2️⃣ Fetch store owner
      const store = await Store.findByPk(order.storeId);
      const sellerId = store?.owner_id;

      // 3️⃣ Find existing pending remittance for same seller & cycle
      const cycleString = `${phaseStart.toLocaleDateString()} - ${phaseEnd.toLocaleDateString()}`;

      let remittance = await SellerRemittance.findOne({
        where: {
          sellerId,
          settlementStatus: "PENDING",
          cycleDate: cycleString,
        },
      });

      // 4️⃣ Calculate amounts for this order
      const amount = Number(order.totalAmount || 0);
      const expenses =
        Number(order.taxAmount || 0) +
        Number(order.shippingAmount || 0) +
        Number(order.discountAmount || 0) +
        Number(order.commissionAmount || 0) +
        Number(order.vendorAmount || 0);

      const codRemit = amount - expenses; // seller earning for this order

      // 5️⃣ CREATE NEW REMITTANCE IF NEEDED
      if (!remittance) {
        remittance = await SellerRemittance.create({
          sellerId,
          remittanceId: "REM-" + Date.now(),
          cycleDate: cycleString,
          paymentScheduledDate: "",
          paymentDate: "",
          totalDeliveryCount: 1,
          totalCODRemittanceAmt: codRemit,
          totalExpenses: expenses,
          amountTransferredToSeller: 0,
          bankAccountNumber: store?.bank_account_no || "",
          utr: null,
          settlementStatus: "PENDING",
        });
      } else {
        // 6️⃣ UPDATE EXISTING REMITTANCE WITH NEW ORDER VALUES
        remittance.totalDeliveryCount += 1;
        remittance.totalCODRemittanceAmt += codRemit;
        remittance.totalExpenses += expenses;
        await remittance.save();
      }

      // 7️⃣ Attach remittanceId to the order
      order.remittanceId = remittance.remittanceId;
    }

    // --------------------------------------------------------------------
    // 🚀 SPECIAL LOGIC: ONLY FOR STATUS = "print"
    // --------------------------------------------------------------------
    if (status === "print" && prevStatus !== "print") {
      // Extract store email safely
      // const storeEmail =
      //   order.store?.email || order.store?.dataValues?.email || null;

      // console.log("Store Email Used For Warehouse Lookup:", storeEmail);

      // const warehouse = await Warehouse.findOne({
      //   where: { email: storeEmail, status: "active" },
      //   transaction: t,
      // });

      // if (!warehouse) {
      //   await t.rollback();
      //   return res.status(400).json({
      //     success: false,
      //     message:
      //       "No active warehouse found for this store. Cannot create shipment.",
      //   });
      // }

    

      // STEP 1 — parse shipping address
      let shippingAddrParsed = order.shippingAddress;
      if (typeof shippingAddrParsed === "string") {
        try {
          shippingAddrParsed = JSON.parse(shippingAddrParsed);
          if (typeof shippingAddrParsed === "string") {
            shippingAddrParsed = JSON.parse(shippingAddrParsed);
          }
        } catch (e) {
          console.error(
            "❌ Failed to parse shipping address:",
            shippingAddrParsed
          );
        }
      }

      // STEP 2 — calculate delivery amount
      const serviceResp = await fetchShiprocketServiceability({
        pickup_postcode:
          order.store?.postal_code ||
          order.store?.pincode ||
          order.store?.postalCode ||
          "",
        delivery_postcode:
          shippingAddrParsed?.postalCode ||
          shippingAddrParsed?.pincode ||
          shippingAddrParsed?.postal_code ||
          "",
        cod:
          (order.paymentMethod || order.payment_method || "")
            .toString()
            .toLowerCase() === "cod",
        weight: Number(order.weight || 1),
        length: Number(order.length || 1),
        breadth: Number(order.breadth || 1),
        height: Number(order.height || 1),
        declared_value: Number(order.subtotal || order.sub_total || 0),
      });

      if (serviceResp && !serviceResp.error) {
        console.log("Shiprocket serviceability:", serviceResp);
        // Example: const couriers = serviceResp.available_courier_companies || serviceResp.data?.available_courier_companies;
      } else {
        console.warn("Serviceability lookup failed:", serviceResp);
      }

      // ⭐⭐ ADDED BLOCK END ⭐⭐

      const shiprocketResponse = await createShipmentInShiprocket(
        {
          ...order.toJSON(),
          items: order.items,
          delivery_amount: order.delivery_amount,
        },
        order.store,
        null, // warehouse,
        order.customer
      );

      console.log("Shiprocket API Response:", shiprocketResponse);

      // If ParcelHub FAILED → rollback and do NOT change status
      if (shiprocketResponse && !shiprocketResponse.error) {
        console.log("Shiprocket shipment created:", shiprocketResponse);

        // ✅ Store Shiprocket IDs for future reference (cancellation, tracking, etc.)
        order.shiprocketOrderId = shiprocketResponse.order_id;
        order.shiprocketShipmentId = shiprocketResponse.shipment_id;

        console.log(
          `Stored Shiprocket IDs - Order: ${order.shiprocketOrderId}, Shipment: ${order.shiprocketShipmentId}`
        );
      } else {
        console.error(
          "Failed to create shipment in Shiprocket:",
          shiprocketResponse
        );
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: "Failed to create shipment in Shiprocket",
          error: shiprocketResponse,
        });
      }

      // Shiprocket can return different shapes. Try extracting an order id / awb
      const orderIdFromResp =
        shiprocketResponse.order_id ||
        shiprocketResponse.data?.order_id ||
        shiprocketResponse.data?.data?.order_id ||
        shiprocketResponse.data?.orders?.[0]?.order_id ||
        shiprocketResponse.data?.data?.orders?.[0]?.order_id ||
        null;

      if (!orderIdFromResp) {
        // If API returned a message, include it
        await t.rollback();
        return res.status(500).json({
          success: false,
          message:
            "Shiprocket shipment creation failed (no order id returned).",
          shiprocketResponse,
        });
      }

      // Store the returned order id as trackingNumber for now; AWB may not be immediately available.
      order.trackingNumber = String(orderIdFromResp);
      order.awb_number =
        shiprocketResponse.data?.awb_number ||
        shiprocketResponse.awb_number ||
        shiprocketResponse.data?.awb ||
        "";

      // Mark the order as print and save
      order.status = "print";
      if (address) order.address = address;
      if (notes) order.notes = notes;

      await order.save({ transaction: t });
    } else if (status === "cancelled" && prevStatus !== "cancelled") {
      // Check if order has been shipped to Shiprocket
      if (order.shiprocketOrderId) {
        console.log(
          `🔴 Cancelling Shiprocket order: ${order.shiprocketOrderId}`
        );

        // Call Shiprocket API to cancel the order
        const cancelResp = await cancelShiprocketOrder(order.shiprocketOrderId);

        if (cancelResp && !cancelResp.error) {
          console.log(
            "✅ Shiprocket order cancelled successfully:",
            cancelResp
          );
        } else {
          console.error("❌ Failed to cancel Shiprocket order:", cancelResp);
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: "Failed to cancel order in Shiprocket",
            error: cancelResp,
          });
        }
      } else {
        console.log(
          "ℹ️ Order not yet shipped to Shiprocket, cancelling locally only"
        );
      }

      // Now update order status in our DB
      order.status = "cancelled";
      if (address) order.address = address;
      if (notes) order.notes = notes;

      await order.save({ transaction: t });
    } else {
      // --------------------------------------------------------------------
      // NORMAL STATUS CHANGE (NOT print)
      // --------------------------------------------------------------------
      if (status) order.status = status;
      if (address) order.address = address;
      if (notes) order.notes = notes;
      if (tracking_number) order.trackingNumber = tracking_number;

      await order.save({ transaction: t });
    }

    // --------------------------------------------------------------------
    // WALLET LOGIC (unchanged)
    // --------------------------------------------------------------------
    if (status && status !== prevStatus) {
      const store = await Store.findByPk(order.storeId, { transaction: t });
      if (store) {
        const vendorWallet = await getOrCreateVendorWallet(store.owner_id, t);

        const totalAmount = parseFloat(order.totalAmount || 0);
        const tax = parseFloat(order.taxAmount || 0);
        const commission = parseFloat(order.commissionAmount || 0);
        const vendorEarning = totalAmount - tax - commission;

        if (status === "delivered" && order.delivered_processed === 0) {
          vendorWallet.pending_amount = Math.max(
            0,
            parseFloat(vendorWallet.pending_amount || 0) - vendorEarning
          );

          vendorWallet.withdrawable_balance =
            parseFloat(vendorWallet.withdrawable_balance || 0) + vendorEarning;

          vendorWallet.total_earned =
            parseFloat(vendorWallet.total_earned || 0) + vendorEarning;

          order.delivered_processed = 1;
        } else if (
          order.delivered_processed === 1 &&
          ["returned", "failed", "cancelled"].includes(status)
        ) {
          vendorWallet.withdrawable_balance = Math.max(
            0,
            parseFloat(vendorWallet.withdrawable_balance || 0) - vendorEarning
          );
          vendorWallet.total_earned = Math.max(
            0,
            parseFloat(vendorWallet.total_earned || 0) - vendorEarning
          );
          vendorWallet.total_tax = Math.max(
            0,
            parseFloat(vendorWallet.total_tax || 0) - tax
          );
          order.delivered_processed = 0;
        }

        await vendorWallet.save({ transaction: t });
        await order.save({ transaction: t });
      }
    }

    // COMMIT EVERYTHING
    await t.commit();

    return res.status(200).json({
      success: true,
      message: "Order updated successfully",
      data: order,
    });
  } catch (error) {
    console.error("Error updating order:", error);
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Server error while updating order",
      error: error.message,
    });
  }
};

exports.getOrdersBySeller = async (req, res) => {
  try {
    const { email } = req.user;
    const { status, search, searchType } = req.query;

    let page = parseInt(req.query.page || "1", 10);
    let limit = parseInt(req.query.limit || "10", 10);
    const offset = (page - 1) * limit;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Seller email is required",
      });
    }

    const store = await db.Store.findOne({ where: { email } });
    if (!store) {
      return res.status(404).json({
        success: false,
        message: "No store found for this seller",
      });
    }

    const whereClause = { storeId: store.id };

    // ⭐ FILTER BY STATUS
    if (status && status !== "all") {
      whereClause.status = status;
    }

    // ⭐ FILTER BY SEARCH TYPE
    if (search && searchType === "orderNumber") {
      whereClause.orderNumber = { [Op.like]: `%${search}%` };
    }

    if (search && searchType === "awb") {
      whereClause.awb_number = { [Op.like]: `%${search}%` };
    }

    const { count: totalOrders, rows: orders } = await db.Order.findAndCountAll(
      {
        where: whereClause,
        include: [
          {
            model: db.OrderItem,
            as: "items",
            include: [
              {
                model: db.Product,
                as: "product",
                attributes: ["id", "name", "image_1", "selling_price"],
              },
              {
                model: db.ProductSku,
                as: "sku",
                attributes: [
                  "id",
                  "sku_code",
                  "size_id",
                  "selling_price",
                  "cost_price",
                  "mrp_price",
                  "quantity",
                  "colour",
                ],
                include: [
                  {
                    model: db.Size,
                    as: "size",
                    attributes: ["id", "name"],
                    required: false,
                  },
                  {
                    model: db.Colour,
                    as: "colourDetails",
                    attributes: ["id", "name", "code"],
                    required: false,
                  },
                ],
                required: false,
              },
            ],
          },
          {
            model: db.User,
            as: "customer",
            attributes: ["id", "first_name", "last_name", "email", "phone"],
          },
        ],
        order: [["createdAt", "DESC"]],
        offset,
        limit,
      }
    );

    const statuses = [
      "pending",
      "confirmed",
      "packaging",
      "out_for_delivery",
      "delivered",
      "returned",
      "failed",
      "cancelled",
    ];

    // Nest SKU inside product object
    const ordersWithNestedSku = orders.map((order) => {
      const orderData = order.toJSON ? order.toJSON() : order;
      if (orderData.items && Array.isArray(orderData.items)) {
        orderData.items = orderData.items.map((item) => ({
          ...item,
          product: item.product
            ? {
                ...item.product,
                sku: item.sku || null,
              }
            : null,
          sku: undefined,
        }));
      }
      return orderData;
    });

    const counts = {};
    await Promise.all(
      statuses.map(async (s) => {
        counts[s] = await db.Order.count({
          where: { storeId: store.id, status: s },
        });
      })
    );

    counts["all"] = Object.values(counts).reduce((sum, v) => sum + v, 0);

    return res.json({
      success: true,
      data: ordersWithNestedSku,
      pagination: {
        totalOrders,
        totalPages: Math.ceil(totalOrders / limit),
        currentPage: page,
      },
      counts,
    });
  } catch (error) {
    console.error("Error fetching seller orders:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

exports.confirmOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findByPk(id);
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    order.status = "Confirmed";
    await order.save();

    res.json({ success: true, message: "Order confirmed successfully", order });
  } catch (error) {
    console.error("Error confirming order:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// exports.generateInvoice = async (req, res) => {
//   let browser;
//   const { id } = req.params;

//   try {
//     const order = await Order.findOne({
//       where: { id },
//       include: [
//         {
//           model: OrderItem,
//           as: "items",
//           include: [
//             {
//               model: Product,
//               as: "product",
//               attributes: ["hsn_code", "gst_percentage"],
//             },
//           ],
//         },
//         { model: Store, as: "store" },
//         { model: User, as: "customer" },
//       ],
//     });

//     if (!order) {
//       return res
//         .status(404)
//         .json({ success: false, message: "Order not found" });
//     }

//     const templatePath = path.join(__dirname, "../templates/invoice.html");
//     const templateHtml = fs.readFileSync(templatePath, "utf8");

//     Handlebars.registerHelper("toFixed", (num, digits) =>
//       parseFloat(num || 0).toFixed(digits || 2)
//     );

//     const template = Handlebars.compile(templateHtml);

//     const shippingAddr = JSON.parse(order.shippingAddress || "{}");
//     const formattedShippingAddress = [
//       shippingAddr.addressLine1,
//       shippingAddr.addressLine2,
//       `${shippingAddr.city || ""}, ${shippingAddr.state || ""} ${
//         shippingAddr.postalCode || ""
//       }`.replace(/^, | ,$|,$/g, ""),
//       shippingAddr.country,
//     ]
//       .filter(Boolean)
//       .join("<br>");

//     let companyLogoBase64 = "https://shopzeo.com/assets/images/logo.svg";
//     try {
//       const logoPath = path.join(__dirname, "../Uploads/shopzeo.jpg");
//       companyLogoBase64 = `data:image/x-icon;base64,${fs
//         .readFileSync(logoPath)
//         .toString("base64")}`;
//     } catch (error) {
//       console.warn("Could not load local logo file, using fallback.");
//     }

//     const storeState = order.store?.state?.toLowerCase().trim();
//     const customerState = shippingAddr.state?.toLowerCase().trim();
//     const isIntraState = storeState === customerState;

//     const totalOrderDiscount = parseFloat(order.discountAmount) || 0;
//     let preDiscountSubtotal = 0;

//     const itemsData = order.items.map((item) => {
//       const rate = parseFloat(item.unitPrice) || 0;
//       const quantity = item.quantity || 0;
//       const itemTotalSellingPrice = rate * quantity;

//       preDiscountSubtotal += itemTotalSellingPrice;

//       const itemDiscountShare =
//         totalOrderDiscount > 0 && order.subtotal > 0
//           ? (itemTotalSellingPrice / order.subtotal) * totalOrderDiscount
//           : 0;

//       const finalItemPriceAfterDiscount =
//         itemTotalSellingPrice - itemDiscountShare;
//       const gstRate = parseFloat(item.product?.gst_percentage) || 0;
//       const taxableValueForItem =
//         finalItemPriceAfterDiscount / (1 + gstRate / 100);
//       const taxAmountForItem =
//         finalItemPriceAfterDiscount - taxableValueForItem;

//       let cgstAmount = 0,
//         sgstAmount = 0,
//         igstAmount = 0;

//       if (isIntraState) {
//         cgstAmount = taxAmountForItem / 2;
//         sgstAmount = taxAmountForItem / 2;
//       } else {
//         igstAmount = taxAmountForItem;
//       }

//       return {
//         name: item.productName,
//         hsn: item.product?.hsn_code || "N/A",
//         rate: rate.toFixed(2),
//         qty: quantity,
//         total: itemTotalSellingPrice.toFixed(2),
//         discount: itemDiscountShare.toFixed(2),
//         taxableValue: taxableValueForItem.toFixed(2),
//         cgstRate: isIntraState ? (gstRate / 2).toFixed(2) + "%" : "-",
//         cgstAmount: isIntraState ? cgstAmount.toFixed(2) : "-",
//         sgstRate: isIntraState ? (gstRate / 2).toFixed(2) + "%" : "-",
//         sgstAmount: isIntraState ? sgstAmount.toFixed(2) : "-",
//         igstRate: !isIntraState ? gstRate.toFixed(2) + "%" : "-",
//         igstAmount: !isIntraState ? igstAmount.toFixed(2) : "-",
//         finalTotal: finalItemPriceAfterDiscount.toFixed(2),
//       };
//     });

//     const shippingCharges = parseFloat(order.shippingAmount) || 0;
//     const savedTotalTax = parseFloat(order.taxAmount) || 0;
//     // grandTotal is strictly order.totalAmount (subtotal + taxAmount), excluding shipping
//     const grandTotal = (parseFloat(order.totalAmount) || 0) - shippingCharges;
//     console.log(
//       `Debug - Invoice Data: subtotal=${preDiscountSubtotal}, tax=${savedTotalTax}, shipping=${shippingCharges}, grandTotal=${grandTotal}`
//     ); // Debug log

//     let finalCgst = 0,
//       finalSgst = 0,
//       finalIgst = 0;
//     if (isIntraState) {
//       finalCgst = savedTotalTax / 2;
//       finalSgst = savedTotalTax / 2;
//     } else {
//       finalIgst = savedTotalTax;
//     }

//     const data = {
//       invoiceTitle: "Tax Invoice",
//       orderNumber: order.orderNumber,
//       createdDate: new Date(order.createdAt).toLocaleDateString(),
//       companyLogo: companyLogoBase64,
//       company: {
//         name: order.store?.name || "Shopzeo",
//         address: order.store?.address || "N/A",
//         gstin: order.store?.gst_number || "N/A",
//         email: order.store?.email || "N/A",
//       },
//       customer: {
//         name: `${order.customer?.first_name || ""} ${
//           order.customer?.last_name || ""
//         }`.trim(),
//         formattedAddress: formattedShippingAddress,
//         phone: shippingAddr.phone || order.customer?.phone || "-",
//       },
//       items: itemsData,
//       subtotal: preDiscountSubtotal.toFixed(2),
//       totalCgst: isIntraState ? finalCgst.toFixed(2) : null,
//       totalSgst: isIntraState ? finalSgst.toFixed(2) : null,
//       totalIgst: !isIntraState ? finalIgst.toFixed(2) : null,
//       totalTax: savedTotalTax.toFixed(2),
//       shipping: (-shippingCharges).toFixed(2), // Display only, not included in grandTotal
//       totalDiscount: totalOrderDiscount.toFixed(2),
//       grandTotal: grandTotal.toFixed(2),
//       isIntraState: isIntraState,
//     };

//     const html = template(data);

//     browser = await puppeteer.launch({
//       headless: "new",
//       args: ["--no-sandbox", "--disable-setuid-sandbox"],
//     });

//     const page = await browser.newPage();
//     await page.setContent(html, { waitUntil: "networkidle0" });
//     const pdfBuffer = await page.pdf({
//       format: "A4",
//       printBackground: true,
//       margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
//     });

//     res.setHeader("Content-Type", "application/pdf");
//     res.setHeader(
//       "Content-Disposition",
//       `attachment; filename=invoice-${order.orderNumber}.pdf`
//     );
//     res.end(pdfBuffer);
//   } catch (err) {
//     console.error("--- FAILED TO GENERATE SELLER INVOICE: DETAILED ERROR ---");
//     console.error("Order ID:", id);
//     console.error("Error Name:", err.name);
//     console.error("Error Message:", err.message);
//     console.error("Error Stack:", err.stack);
//     res.status(500).json({
//       success: false,
//       message: "Failed to generate invoice. Check server logs for details.",
//       error: err.message,
//     });
//   } finally {
//     if (browser) {
//       await browser.close();
//     }
//   }
// };
exports.generateInvoice = async (req, res) => {
  const { id } = req.params;

  try {
    // 1️⃣ Fetch order with Shiprocket order ID
    const order = await Order.findOne({
      where: { id },
      include: [
        { model: Store, as: "store" },
        { model: User, as: "customer" },
        { model: OrderItem, as: "items" },
      ],
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // 2️⃣ Check if order has been shipped to Shiprocket (has shiprocket_order_id)
    if (!order.shiprocketOrderId) {
      return res.status(400).json({
        success: false,
        message:
          "Order has not been shipped yet. Cannot generate invoice from Shiprocket.",
        hint: "Order must be in 'print' status or higher to have a Shiprocket order ID",
      });
    }

    // 3️⃣ Get Shiprocket JWT token
    let token = process.env.SHIPROCKET_API_TOKEN || null;
    const looksLikeJWT = (t) =>
      typeof t === "string" && t.split(".").length === 3;

    if (!looksLikeJWT(token)) {
      token = await fetchShiprocketToken();
      if (!looksLikeJWT(token)) {
        console.error("Failed to obtain valid Shiprocket JWT token");
        return res.status(401).json({
          success: false,
          message: "Failed to authenticate with Shiprocket",
        });
      }
    }

    // 4️⃣ Call Shiprocket invoice generation API
    const baseUrl =
      process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in";
    const url = `${baseUrl}/v1/external/orders/print/invoice`;

    console.log(
      `📄 Generating invoice from Shiprocket for order: ${order.shiprocketOrderId}`
    );

    const shiprocketResponse = await axios.post(
      url,
      {
        ids: [order.shiprocketOrderId], // Send as array
      },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        timeout: 20000,
      }
    );

    console.log("✅ Shiprocket invoice response:", shiprocketResponse.data);

    // 5️⃣ Check if invoice was created successfully
    const { is_invoice_created, invoice_url, not_created, irn_no } =
      shiprocketResponse.data;

    if (!is_invoice_created || !invoice_url) {
      console.error(
        "❌ Shiprocket could not create invoice. Not created:",
        not_created
      );
      return res.status(400).json({
        success: false,
        message: "Shiprocket could not generate invoice for this order",
        details: not_created,
      });
    }

    // 6️⃣ Download PDF from Shiprocket S3 URL and send to client
    const pdfResponse = await axios.get(invoice_url, {
      responseType: "arraybuffer",
      timeout: 30000,
    });

    // 7️⃣ Send PDF to frontend
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=invoice-${order.orderNumber}.pdf`
    );

    // Store invoice URL in database for future reference (optional)
    await Order.update(
      { invoiceUrl: invoice_url, irnNumber: irn_no || null },
      { where: { id: order.id } }
    );

    res.end(Buffer.from(pdfResponse.data));
  } catch (err) {
    console.error("--- FAILED TO GENERATE INVOICE FROM SHIPROCKET ---");
    console.error("Order ID:", id);
    console.error("Error Message:", err.message);
    console.error("Error Response:", err.response?.data || err);

    res.status(err.response?.status || 500).json({
      success: false,
      message: "Failed to generate invoice from Shiprocket",
      error: err.message,
      shiprocketError: err.response?.data,
    });
  }
};
exports.generateLabel = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findOne({
      where: { id },
      include: [
        { model: Store, as: "store" },
        { model: User, as: "customer" },
        { model: OrderItem, as: "items" },
      ],
    });

    if (!order) return res.status(404).send("Order not found");

    const productIds = order.items.map((i) => i.productId);
    const products = await Product.findAll({ where: { id: productIds } });

    const productMap = {};
    products.forEach((p) => (productMap[p.id] = p));

    const shipping = order.shippingAddress
      ? JSON.parse(order.shippingAddress)
      : {};

    let totalWeight = 0;
    let dimensions = { length: 0, breadth: 0, height: 0 };

    order.items.forEach((item) => {
      const prod = productMap[item.productId];
      if (prod) {
        const qty = item.quantity || 1;
        totalWeight += parseFloat(prod.packaging_weight || 0) * qty;
        dimensions.length = Math.max(
          dimensions.length,
          parseFloat(prod.packaging_length || 0)
        );
        dimensions.breadth = Math.max(
          dimensions.breadth,
          parseFloat(prod.packaging_breadth || 0)
        );
        dimensions.height += parseFloat(prod.packaging_height || 0) * qty;
      }
    });

    const dimensionStr = `${dimensions.length}*${dimensions.breadth}*${dimensions.height} cm`;
    const weightStr = `${totalWeight.toFixed(2)} KG`;

    const itemsData = order.items.map((item) => {
      const prod = productMap[item.productId];
      return {
        name: item.productName || prod?.name || "-",
        code: prod?.product_code || "-",
        sku: prod?.sku_id || "-",
        qty: item.quantity || 0,
      };
    });

    let storeLogo = order.store?.logo || "";
    if (storeLogo) {
      storeLogo = getBase64FromLocalUrl(storeLogo);
    }
    let awbNumber = order.awb_number || 0;
    const trackingNumber = order.trackingNumber || "";
    const barcodePng = await bwipjs.toBuffer({
      bcid: "code128",
      text: awbNumber,
      scale: 3,
      height: 100,
      includetext: false,
      backgroundcolor: "FFFFFF",
    });
    const barcodeBase64 = `data:image/png;base64,${barcodePng.toString(
      "base64"
    )}`;

    const data = {
      customer: {
        name: `${order.customer?.first_name || ""} ${
          order.customer?.last_name || ""
        }`,
        address: shipping.addressLine1 || "-",
        city: shipping.city || "-",
        state: shipping.state || "-",
        pincode: shipping.pincode || "-",
        phone: shipping.phone || "-",
      },
      store: {
        name: order.store?.name || "-",
        address: order.store?.address || "-",
        gstin: order.store?.gst_number || "-",
        logo: storeLogo,
      },
      dimensions: dimensionStr,
      weight: weightStr,
      awb: awbNumber,
      trackingNumber: trackingNumber,
      barcode: barcodeBase64,
      routingCode: "BAN/OKS",
      paymentMethod: order.paymentMethod || "-",
      invoiceNo: order.orderNumber || "-",
      invoiceDate: order.createdAt
        ? new Date(order.createdAt).toLocaleDateString()
        : "-",
      items: itemsData,
    };

    const templatePath = path.join(__dirname, "../templates/label.html");
    const templateHtml = fs.readFileSync(templatePath, "utf8");
    const template = Handlebars.compile(templateHtml);
    const html = template(data);

    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdfBuffer = await page.pdf({ format: "A4", printBackground: true });
    await browser.close();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=label-${id}.pdf`
    );
    res.end(pdfBuffer);
  } catch (error) {
    console.error("generateLabel error:", error.message);
    res.status(500).send("Internal Server Error");
  }
};

exports.generateCustomerInvoice = async (req, res) => {
  let browser;
  const { orderNumber } = req.params;
  const userId = req.user.id;

  try {
    const order = await Order.findOne({
      where: { orderNumber, customerId: userId },
      include: [
        {
          model: OrderItem,
          as: "items",
          include: [
            {
              model: Product,
              as: "product",
              attributes: ["hsn_code", "gst_percentage"],
            },
          ],
        },
        { model: Store, as: "store" },
        { model: User, as: "customer" },
      ],
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found or you do not have permission to view it.",
      });
    }

    const templatePath = path.join(
      __dirname,
      "../templates/customerInvoice.html"
    );
    const templateHtml = fs.readFileSync(templatePath, "utf8");

    Handlebars.registerHelper("toFixed", (num, digits) =>
      parseFloat(num || 0).toFixed(digits || 2)
    );

    const template = Handlebars.compile(templateHtml);

    const shippingAddr = JSON.parse(order.shippingAddress || "{}");
    const formattedShippingAddress = [
      shippingAddr.addressLine1,
      shippingAddr.addressLine2,
      `${shippingAddr.city || ""}, ${shippingAddr.state || ""} ${
        shippingAddr.postalCode || ""
      }`.replace(/^, | ,$|,$/g, ""),
      shippingAddr.country,
    ]
      .filter(Boolean)
      .join("<br>");

    let companyLogoBase64 = "https://shopzeo.com/assets/images/logo.svg";
    try {
      const logoPath = path.join(__dirname, "../uploads/shopzeo.jpg");
      companyLogoBase64 = `data:image/x-icon;base64,${fs
        .readFileSync(logoPath)
        .toString("base64")}`;
    } catch (error) {
      console.warn("Could not load local logo file, using fallback.");
    }

    const storeState = order.store?.state?.toLowerCase().trim();
    const customerState = shippingAddr.state?.toLowerCase().trim();
    const isIntraState = storeState === customerState;

    const totalOrderDiscount = parseFloat(order.discountAmount) || 0;
    let preDiscountSubtotal = 0;

    const itemsData = order.items.map((item) => {
      const rate = parseFloat(item.unitPrice) || 0;
      const quantity = item.quantity || 0;
      const itemTotalSellingPrice = rate * quantity;

      preDiscountSubtotal += itemTotalSellingPrice;

      const itemDiscountShare =
        totalOrderDiscount > 0 && order.subtotal > 0
          ? (itemTotalSellingPrice / order.subtotal) * totalOrderDiscount
          : 0;

      const finalItemPriceAfterDiscount =
        itemTotalSellingPrice - itemDiscountShare;
      const gstRate = parseFloat(item.product?.gst_percentage) || 0;
      const taxableValueForItem =
        finalItemPriceAfterDiscount / (1 + gstRate / 100);
      const taxAmountForItem =
        finalItemPriceAfterDiscount - taxableValueForItem;

      let cgstAmount = 0,
        sgstAmount = 0,
        igstAmount = 0;

      if (isIntraState) {
        cgstAmount = taxAmountForItem / 2;
        sgstAmount = taxAmountForItem / 2;
      } else {
        igstAmount = taxAmountForItem;
      }

      return {
        name: item.productName,
        hsn: item.product?.hsn_code || "N/A",
        rate: rate.toFixed(2),
        qty: quantity,
        total: itemTotalSellingPrice.toFixed(2),
        discount: itemDiscountShare.toFixed(2),
        taxableValue: taxableValueForItem.toFixed(2),
        cgstRate: isIntraState ? (gstRate / 2).toFixed(2) + "%" : "-",
        cgstAmount: isIntraState ? cgstAmount.toFixed(2) : "-",
        sgstRate: isIntraState ? (gstRate / 2).toFixed(2) + "%" : "-",
        sgstAmount: isIntraState ? sgstAmount.toFixed(2) : "-",
        igstRate: !isIntraState ? gstRate.toFixed(2) + "%" : "-",
        igstAmount: !isIntraState ? igstAmount.toFixed(2) : "-",
        finalTotal: finalItemPriceAfterDiscount.toFixed(2),
      };
    });

    const shippingCharges = parseFloat(order.shippingAmount) || 0;
    const savedTotalTax = parseFloat(order.taxAmount) || 0;
    const grandTotal = (parseFloat(order.totalAmount) || 0) - shippingCharges;
    console.log(
      `Debug - Customer Invoice Data: subtotal=${preDiscountSubtotal}, tax=${savedTotalTax}, shipping=${shippingCharges}, grandTotal=${grandTotal}`
    ); // Debug log

    let finalCgst = 0,
      finalSgst = 0,
      finalIgst = 0;
    if (isIntraState) {
      finalCgst = savedTotalTax / 2;
      finalSgst = savedTotalTax / 2;
    } else {
      finalIgst = savedTotalTax;
    }

    const data = {
      invoiceTitle: "Tax Invoice",
      orderNumber: order.orderNumber,
      createdDate: new Date(order.createdAt).toLocaleDateString(),
      companyLogo: companyLogoBase64,
      company: {
        name: order.store?.name || "Shopzeo",
        address: order.store?.address || "N/A",
        gstin: order.store?.gst_number || "N/A",
        email: order.store?.email || "N/A",
      },
      customer: {
        name: `${order.customer?.first_name || ""} ${
          order.customer?.last_name || ""
        }`.trim(),
        formattedAddress: formattedShippingAddress,
        phone: shippingAddr.phone || order.customer?.phone || "-",
      },
      items: itemsData,
      subtotal: preDiscountSubtotal.toFixed(2),
      totalCgst: isIntraState ? finalCgst.toFixed(2) : null,
      totalSgst: isIntraState ? finalSgst.toFixed(2) : null,
      totalIgst: !isIntraState ? finalIgst.toFixed(2) : null,
      totalTax: savedTotalTax.toFixed(2),
      shipping: (-shippingCharges).toFixed(2),
      totalDiscount: totalOrderDiscount.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      isIntraState: isIntraState,
    };

    const html = template(data);

    browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=invoice-${order.orderNumber}.pdf`
    );
    res.end(pdfBuffer);
  } catch (err) {
    console.error(
      "--- FAILED TO GENERATE CUSTOMER INVOICE: DETAILED ERROR ---"
    );
    console.error("Order Number:", orderNumber);
    console.error("User ID:", userId);
    console.error("Error Name:", err.name);
    console.error("Error Message:", err.message);
    console.error("Error Stack:", err.stack);
    res.status(500).json({
      success: false,
      message: "Failed to generate invoice. Check server logs for details.",
      error: err.message,
    });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
};
exports.deleteOrder = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;

    const order = await Order.findByPk(id, { transaction: t });
    if (!order) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    // Only allow deleting orders that are already in a final state.
    const deletableStatuses = ["cancelled", "failed", "returned"];
    if (!deletableStatuses.includes(order.status)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message:
          "Only cancelled, failed, or returned orders can be deleted permanently.",
      });
    }

    // Remove order items first
    await OrderItem.destroy({
      where: { orderId: order.id },
      transaction: t,
    });

    // Delete the order itself
    await order.destroy({ transaction: t });

    await t.commit();
    return res.status(200).json({
      success: true,
      message: "Order deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting order:", error);
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Failed to delete order",
      error: error.message,
    });
  }
};
exports.bulkDeleteOrders = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { orderIds } = req.body;

    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: "orderIds must be a non-empty array",
      });
    }

    // Allowed only cancelled / failed / returned
    const deletableStatuses = ["cancelled", "failed", "returned"];

    const orders = await Order.findAll({
      where: { id: orderIds },
      transaction: t,
    });

    if (!orders.length) {
      await t.rollback();
      return res
        .status(404)
        .json({ success: false, message: "No orders found" });
    }

    // Validate statuses
    const invalidOrders = orders.filter(
      (o) => !deletableStatuses.includes(o.status)
    );

    if (invalidOrders.length > 0) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message:
          "Some orders cannot be deleted because they are not cancelled/failed/returned.",
      });
    }

    // Delete items → orders
    await OrderItem.destroy({
      where: { orderId: orderIds },
      transaction: t,
    });

    await Order.destroy({
      where: { id: orderIds },
      transaction: t,
    });

    await t.commit();

    return res.status(200).json({
      success: true,
      message: `${orderIds.length} orders deleted successfully.`,
    });
  } catch (error) {
    console.error("Bulk Delete Error:", error);
    await t.rollback();
    return res.status(500).json({
      success: false,
      message: "Server error while deleting orders",
      error: error.message,
    });
  }
};
exports.getRemittanceSummary = async (req, res) => {
  try {
    const { Op } = require("sequelize");

    const today = new Date();
    const day = today.getDay();

    let phaseStart, phaseEnd, nextPayoutDate;

    if (day >= 1 && day <= 4) {
      const monday = new Date(today);
      monday.setDate(today.getDate() - (day - 1));

      const thursday = new Date(monday);
      thursday.setDate(monday.getDate() + 3);

      phaseStart = monday;
      phaseEnd = thursday;
      nextPayoutDate = thursday.toLocaleDateString();
    } else {
      const friday = new Date(today);
      friday.setDate(today.getDate() - ((day === 0 ? 7 : day) - 5));

      const sunday = new Date(friday);
      sunday.setDate(friday.getDate() + 2);

      phaseStart = friday;
      phaseEnd = sunday;
      nextPayoutDate = sunday.toLocaleDateString();
    }

    phaseStart.setHours(0, 0, 0, 0);
    phaseEnd.setHours(23, 59, 59, 999);

    // ----------------------------------
    // CURRENT PHASE = delivered + pending
    // ----------------------------------
    const currentOrders = await Order.findAll({
      where: {
        status: "delivered",
        remittanceStatus: "pending",
        actualDelivery: { [Op.between]: [phaseStart, phaseEnd] },
      },
    });

    const currentDelivered = currentOrders.length;

    const currentAmount = currentOrders.reduce(
      (s, o) => s + Number(o.totalAmount),
      0
    );
    const currentExpenses = currentOrders.reduce(
      (s, o) =>
        s +
        Number(o.taxAmount) +
        Number(o.shippingAmount) +
        Number(o.discountAmount) +
        Number(o.commissionAmount) +
        Number(o.vendorAmount),
      0
    );

    const currentCodRemit = currentAmount - currentExpenses;

    // ----------------------------------
    // LIFETIME = ALL transferred orders
    // ----------------------------------
    const lifetimeOrders = await Order.findAll({
      where: {
        status: "delivered",
        remittanceStatus: "transferred",
      },
    });

    const lifetimeDelivered = lifetimeOrders.length;

    const lifetimeAmount = lifetimeOrders.reduce(
      (s, o) => s + Number(o.totalAmount),
      0
    );

    const lifetimeExpenses = lifetimeOrders.reduce(
      (s, o) =>
        s +
        Number(o.taxAmount) +
        Number(o.shippingAmount) +
        Number(o.discountAmount) +
        Number(o.commissionAmount) +
        Number(o.vendorAmount),
      0
    );

    const lifetimeFinal = lifetimeAmount - lifetimeExpenses;

    return res.json({
      success: true,
      data: {
        currentPhase: {
          totalDelivered: currentDelivered,
          codRemittance: currentCodRemit,
          totalExpenses: currentExpenses,
          transferredToSeller: currentCodRemit,
          nextPayoutDate,
        },
        previousPhase: {
          totalDelivered: lifetimeDelivered,
          codRemittance: lifetimeFinal,
          totalExpenses: lifetimeExpenses,
          transferredToSeller: lifetimeFinal,
        },
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to load remittance summary",
    });
  }
};

exports.getSellerRemittanceSummary = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const { Op } = require("sequelize");

    const stores = await Store.findAll({
      where: { owner_id: sellerId },
      attributes: ["id"],
    });

    const storeIds = stores.map((s) => s.id);
    if (!storeIds.length) {
      return res.json({
        success: true,
        data: {
          currentPhase: {
            totalDelivered: 0,
            codRemittance: 0,
            totalExpenses: 0,
            transferredToSeller: 0,
            nextPayoutDate: "",
          },
          previousPhase: {
            totalDelivered: 0,
            codRemittance: 0,
            totalExpenses: 0,
            transferredToSeller: 0,
          },
        },
      });
    }

    // ---- Phase logic ----
    const today = new Date();
    const day = today.getDay();

    let phaseStart, phaseEnd, nextPayoutDate;

    if (day >= 1 && day <= 4) {
      const monday = new Date(today);
      monday.setDate(today.getDate() - (day - 1));

      const thursday = new Date(monday);
      thursday.setDate(monday.getDate() + 3);

      phaseStart = monday;
      phaseEnd = thursday;
      nextPayoutDate = thursday.toLocaleDateString();
    } else {
      const friday = new Date(today);
      friday.setDate(today.getDate() - ((day === 0 ? 7 : day) - 5));

      const sunday = new Date(friday);
      sunday.setDate(friday.getDate() + 2);

      phaseStart = friday;
      phaseEnd = sunday;
      nextPayoutDate = sunday.toLocaleDateString();
    }

    phaseStart.setHours(0, 0, 0, 0);
    phaseEnd.setHours(23, 59, 59, 999);

    // --------------------------
    // CURRENT PHASE = pending
    // --------------------------
    const currentOrders = await Order.findAll({
      where: {
        status: "delivered",
        remittanceStatus: "pending",
        storeId: { [Op.in]: storeIds },
        actualDelivery: { [Op.between]: [phaseStart, phaseEnd] },
      },
    });

    const currentDelivered = currentOrders.length;

    const currentAmount = currentOrders.reduce(
      (s, o) => s + Number(o.totalAmount),
      0
    );

    const currentExpenses = currentOrders.reduce(
      (s, o) =>
        s +
        Number(o.taxAmount) +
        Number(o.shippingAmount) +
        Number(o.discountAmount) +
        Number(o.commissionAmount) +
        Number(o.vendorAmount),
      0
    );

    const currentFinal = currentAmount - currentExpenses;

    // --------------------------
    // LIFETIME = transferred
    // --------------------------
    const lifetimeOrders = await Order.findAll({
      where: {
        status: "delivered",
        remittanceStatus: "transferred",
        storeId: { [Op.in]: storeIds },
      },
    });

    const lifetimeDelivered = lifetimeOrders.length;

    const lifetimeAmount = lifetimeOrders.reduce(
      (s, o) => s + Number(o.totalAmount),
      0
    );

    const lifetimeExpenses = lifetimeOrders.reduce(
      (s, o) =>
        s +
        Number(o.taxAmount) +
        Number(o.shippingAmount) +
        Number(o.discountAmount) +
        Number(o.commissionAmount) +
        Number(o.vendorAmount),
      0
    );

    const lifetimeFinal = lifetimeAmount - lifetimeExpenses;

    return res.json({
      success: true,
      data: {
        currentPhase: {
          totalDelivered: currentDelivered,
          codRemittance: currentFinal,
          totalExpenses: currentExpenses,
          transferredToSeller: currentFinal,
          nextPayoutDate,
        },
        previousPhase: {
          totalDelivered: lifetimeDelivered,
          codRemittance: lifetimeFinal,
          totalExpenses: lifetimeExpenses,
          transferredToSeller: lifetimeFinal,
        },
      },
    });
  } catch (err) {
    console.error("Seller remittance error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load seller remittance summary",
    });
  }
};

// GET /api/orders/remittance/pending/:sellerId
exports.getSellerPendingAmount = async (req, res) => {
  try {
    const sellerId = req.params.sellerId;
    const { Op } = require("sequelize");

    // 1️⃣ Fetch store IDs of seller
    const stores = await Store.findAll({
      where: { owner_id: sellerId },
      attributes: ["id"],
    });

    const storeIds = stores.map((s) => s.id);
    if (!storeIds.length) {
      return res.json({
        success: true,
        pendingPayout: 0,
        ordersCount: 0,
      });
    }

    // 2️⃣ Determine current phase window
    const today = new Date();
    const day = today.getDay();

    let phaseStart, phaseEnd;

    if (day >= 1 && day <= 4) {
      const monday = new Date(today);
      monday.setDate(today.getDate() - (day - 1));
      const thursday = new Date(monday);
      thursday.setDate(monday.getDate() + 3);

      phaseStart = monday;
      phaseEnd = thursday;
    } else {
      const friday = new Date(today);
      friday.setDate(today.getDate() - ((day === 0 ? 7 : day) - 5));
      const sunday = new Date(friday);
      sunday.setDate(friday.getDate() + 2);

      phaseStart = friday;
      phaseEnd = sunday;
    }

    phaseStart.setHours(0, 0, 0, 0);
    phaseEnd.setHours(23, 59, 59, 999);

    // 3️⃣ Fetch only unprocessed delivered orders in this phase
    const orders = await Order.findAll({
      where: {
        status: "delivered",
        remittanceStatus: "pending",

        storeId: { [Op.in]: storeIds },
        actualDelivery: { [Op.between]: [phaseStart, phaseEnd] },
      },
    });

    // 4️⃣ SUM total_amount
    const totalAmount = orders.reduce(
      (sum, o) => sum + Number(o.totalAmount),
      0
    );

    // 5️⃣ SUM expenses
    const totalExpenses = orders.reduce((sum, o) => {
      return (
        sum +
        Number(o.taxAmount) +
        Number(o.shippingAmount) +
        Number(o.discountAmount) +
        Number(o.commissionAmount) +
        Number(o.vendorAmount)
      );
    }, 0);

    // 6️⃣ Final payout
    const finalPayout = totalAmount - totalExpenses;

    return res.json({
      success: true,
      phaseStart,
      phaseEnd,
      pendingPayout: finalPayout,
      ordersCount: orders.length,
    });
  } catch (err) {
    console.error("Get pending seller amount error:", err);
    return res.status(500).json({ success: false });
  }
};

exports.transferSellerPayment = async (req, res) => {
  try {
    const {
      sellerId,
      remittanceId, // 🔥 from frontend
      utr,
      bankAccount,
      amount,
      cycleDate,
      ordersCount,
      codRemittance,
      totalExpenses,
    } = req.body;

    const { Op } = require("sequelize");

    // 1️⃣ Fetch seller stores
    const stores = await Store.findAll({
      where: { owner_id: sellerId },
      attributes: ["id"],
    });

    const storeIds = stores.map((s) => s.id);
    if (!storeIds.length)
      return res.status(400).json({
        success: false,
        message: "Seller has no stores.",
      });

    // 2️⃣ Calculate phase window
    const today = new Date();
    const day = today.getDay();
    let phaseStart, phaseEnd;

    if (day >= 1 && day <= 4) {
      const monday = new Date(today);
      monday.setDate(today.getDate() - (day - 1));
      phaseStart = monday;

      const thursday = new Date(monday);
      thursday.setDate(monday.getDate() + 3);
      phaseEnd = thursday;
    } else {
      const friday = new Date(today);
      friday.setDate(today.getDate() - ((day === 0 ? 7 : day) - 5));
      phaseStart = friday;

      const sunday = new Date(friday);
      sunday.setDate(friday.getDate() + 2);
      phaseEnd = sunday;
    }

    phaseStart.setHours(0, 0, 0, 0);
    phaseEnd.setHours(23, 59, 59, 999);

    // 3️⃣ Convert to dd/mm/yyyy
    const paymentDateStr = new Date().toLocaleDateString("en-GB");
    const paymentScheduledStr = new Date().toLocaleDateString("en-GB");

    // 4️⃣ Find the same remittance row created earlier
    const rem = await SellerRemittance.findOne({ where: { remittanceId } });

    if (!rem) {
      return res.status(404).json({
        success: false,
        message: "Remittance record not found.",
      });
    }

    // 5️⃣ Update it
    await rem.update({
      utr,
      bankAccountNumber: bankAccount || "",
      cycleDate,
      totalDeliveryCount: ordersCount,
      totalCODRemittanceAmt: codRemittance,
      totalExpenses,
      amountTransferredToSeller: amount,
      settlementStatus: "COMPLETED",
      paymentDate: paymentDateStr,
      paymentScheduledDate: paymentScheduledStr,
    });

    // 6️⃣ Mark orders as transferred
    await Order.update(
      {
        remittanceStatus: "transferred",
      },
      {
        where: {
          status: "delivered",
          remittanceStatus: "pending",
          storeId: { [Op.in]: storeIds },
          actualDelivery: { [Op.between]: [phaseStart, phaseEnd] },
        },
      }
    );

    return res.json({ success: true, updated: true, remittance: rem });
  } catch (err) {
    console.error("Transfer error:", err);
    res.status(500).json({
      success: false,
      message: "Transfer failed",
      error: err.message,
    });
  }
};

// GET: All remittance history for all sellers
exports.getAdminRemittanceHistory = async (req, res) => {
  try {
    let page = Number(req.query.page) || 1;
    let limit = Number(req.query.limit) || 5;
    let offset = (page - 1) * limit;

    // Total count
    const totalRecords = await SellerRemittance.count();

    // Fetch paginated history
    const history = await SellerRemittance.findAll({
      order: [["created_at", "DESC"]],
      limit,
      offset,
      raw: true,
    });

    return res.json({
      success: true,
      history,
      page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
    });
  } catch (err) {
    console.error("Admin history fetch error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load payment history",
    });
  }
};
exports.downloadAdminRemittanceHistory = async (req, res) => {
  try {
    const history = await SellerRemittance.findAll({
      order: [["created_at", "DESC"]],
      raw: true,
    });

    if (!history.length) {
      return res
        .status(404)
        .json({ success: false, message: "No history found" });
    }

    const fields = [
      "id",
      "sellerId",
      "cycleDate",
      "remittanceId",
      "paymentScheduledDate",
      "paymentDate",
      "totalDeliveryCount",
      "totalCODRemittanceAmt",
      "totalExpenses",
      "amountTransferredToSeller",
      "utr",
      "settlementStatus",
      "created_at",
    ];

    const json2csv = new Parser({ fields });
    const csv = json2csv.parse(history);

    res.header("Content-Type", "text/csv");
    res.attachment("remittance-history.csv");
    return res.send(csv);
  } catch (err) {
    console.error("CSV Download error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to download history",
    });
  }
};
exports.getSellerRemittanceHistory = async (req, res) => {
  try {
    const sellerId = req.params.sellerId;

    const stores = await Store.findAll({
      where: { owner_id: sellerId },
      attributes: ["owner_id"],
    });

    if (!stores.length) {
      return res.json({ success: true, history: [] });
    }

    const history = await SellerRemittance.findAll({
      where: { sellerId },
      order: [["created_at", "DESC"]],
    });

    // ------------------------------
    // GROUP BY CYCLE DATE
    // ------------------------------
    const grouped = {};

    for (const r of history) {
      if (!grouped[r.cycleDate]) {
        grouped[r.cycleDate] = {
          cycleDate: r.cycleDate,
          remittances: [], // store all remittance rows
          deliveredCount: 0,
          codRemitted: 0,
          expenses: 0,
          transferred: 0,
          paidOn: r.paymentDate || "-",
        };
      }

      grouped[r.cycleDate].remittances.push({
        remittanceId: r.remittanceId,
        totalDeliveryCount: r.totalDeliveryCount,
        codAmt: r.totalCODRemittanceAmt,
        expenses: r.totalExpenses,
        transferred: r.amountTransferredToSeller,
        utr: r.utr,
        paymentDate: r.paymentDate,
      });

      grouped[r.cycleDate].deliveredCount += r.totalDeliveryCount;
      grouped[r.cycleDate].codRemitted += r.totalCODRemittanceAmt;
      grouped[r.cycleDate].expenses += r.totalExpenses;
      grouped[r.cycleDate].transferred += r.amountTransferredToSeller;

      grouped[r.cycleDate].paidOn = r.paymentDate;
    }

    return res.json({
      success: true,
      history: Object.values(grouped),
    });
  } catch (err) {
    console.error("Seller remittance history error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load remittance history",
    });
  }
};
exports.getRemittanceDetailsByCycle = async (req, res) => {
  const { Op } = require("sequelize");
  try {
    const { sellerId } = req.params;
    const cycleDate = req.query.cycleDate;

    const searchType = req.query.searchType || null;
    const searchValue = req.query.searchValue || "";
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 5;
    const offset = (page - 1) * limit;

    if (!sellerId || !cycleDate) {
      return res.json({ success: false, message: "Missing params" });
    }

    // --------- Parse Cycle (24/11/2025 - 27/11/2025) -----------
    const [startStr, endStr] = cycleDate.split(" - ");
    const [sd, sm, sy] = startStr.split("/").map(Number);
    const [ed, em, ey] = endStr.split("/").map(Number);

    const cycleStart = new Date(sy, sm - 1, sd, 0, 0, 0);
    const cycleEnd = new Date(ey, em - 1, ed, 23, 59, 59);

    // --------- FETCH REMITTANCE RECORDS ----------
    const records = await SellerRemittance.findAll({
      where: { sellerId, cycleDate },
      raw: true,
    });

    if (!records.length) {
      return res.json({ success: false, message: "No records found" });
    }

    // --------- SUMMARY ----------
    const summary = {
      totalDelivered: records.reduce(
        (s, r) => s + Number(r.totalDeliveryCount || 0),
        0
      ),
      totalCODRemittanceAmount: records.reduce(
        (s, r) => s + Number(r.totalCODRemittanceAmt || 0),
        0
      ),
      totalExpenses: records.reduce(
        (s, r) => s + Number(r.totalExpenses || 0),
        0
      ),
      amountTransferred: records.reduce(
        (s, r) => s + Number(r.amountTransferredToSeller || 0),
        0
      ),
      paymentDate: records[records.length - 1].paymentDate || "-",
    };
    summary.netAmountOfCycle =
      summary.totalCODRemittanceAmount - summary.totalExpenses;
    summary.cycleDate = cycleDate;

    const remittanceIds = records.map((r) => r.remittanceId);

    // -------- FETCH ALL ORDERS ----------
    let orders = await Order.findAll({
      where: { remittanceId: remittanceIds },
      raw: true,
    });

    // -------- SEARCH ----------
    if (searchType && searchValue) {
      if (searchType === "orderId") {
        orders = orders.filter((o) =>
          String(o.orderNumber)
            .toLowerCase()
            .includes(searchValue.toLowerCase())
        );
      } else if (searchType === "awb") {
        orders = orders.filter((o) =>
          String(o.awb_number).toLowerCase().includes(searchValue.toLowerCase())
        );
      }
    }

    const totalFiltered = orders.length;
    const paginatedOrders = orders.slice(offset, offset + limit);

    // -------- COD REMITTANCE TAB ----------
    const codRemittance = paginatedOrders
      .filter((o) => String(o.paymentMethod || "").toLowerCase() === "cod")
      .map((o) => ({
        day: cycleDate,
        orderId: o.orderNumber,
        orderCreatedAt: o.createdAt,
        awbNumber: o.awb_number,
        transactionType: "Revenue",
        transactionDetails: "COD Amount",
        amount: Number(o.subtotal || 0) - Number(o.shippingAmount || 0),
        triggerState: "Delivered",
      }));

    // -------- SHIPPING TAB ----------
    const shippingCharge = paginatedOrders
      .filter((o) => Number(o.shippingAmount) > 0)
      .map((o) => ({
        day: cycleDate,
        orderId: o.orderNumber,
        orderCreatedAt: o.createdAt,
        awbNumber: o.awb_number,
        transactionType: "Spend",
        transactionDetails: "Shipping",
        amount: Number(o.shippingAmount),
        triggerState: "Delivered",
      }));

    // -------- SERVICE FEE TAB ----------
    const serviceFee = paginatedOrders.map((o) => ({
      day: cycleDate,
      orderId: o.orderNumber,
      orderCreatedAt: o.createdAt,
      awbNumber: o.awb_number,
      transactionType: "Spend",
      transactionDetails: "Service Fee",
      amount: Number(o.commissionAmount),
      triggerState: "Delivered",
    }));

    // -------- MARKETING — DAYWISE ----------
    const dayWise = [];
    let cur = new Date(cycleStart);

    while (cur <= cycleEnd) {
      const d = new Date(cur);
      const dayStart = new Date(d.setHours(0, 0, 0, 0));
      const dayEnd = new Date(d.setHours(23, 59, 59, 999));

      const txns = await db.WalletTransaction.findAll({
        where: {
          vendor_id: sellerId,
          created_at: { [Op.between]: [dayStart, dayEnd] },
        },
        raw: true,
      });

      const sum = txns.reduce((s, t) => s + Number(t.amount || 0), 0);
      const dateStr = cur.toLocaleDateString("en-GB"); // dd/mm/yyyy

      dayWise.push({
        day: dateStr,
        orderId: "-",
        orderCreatedAt: dateStr,
        awbNumber: "-",
        transactionType: sum >= 0 ? "Spend" : "Credit",
        transactionDetails: "Marketing Spend",
        amount: sum || 0, // return 0 when no data
        triggerState: "system",
      });

      cur.setDate(cur.getDate() + 1);
    }

    return res.json({
      success: true,
      cycleDate,
      summary,
      codRemittance,
      shippingCharge,
      serviceFee,
      marketingData: dayWise,
      totalRecords: totalFiltered,
      page,
      limit,
      totalPages: Math.ceil(totalFiltered / limit),
    });
  } catch (err) {
    console.error("getRemittanceDetailsByCycle error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

exports.downloadRemittanceCycleCSV = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const cycleDate = req.query.cycleDate;

    if (!sellerId || !cycleDate) {
      return res.status(400).send("Missing sellerId or cycleDate");
    }

    const records = await SellerRemittance.findAll({
      where: { sellerId, cycleDate },
      raw: true,
    });

    if (!records.length) {
      return res.status(404).send("No remittance data found");
    }

    const remittanceIds = records.map((r) => r.remittanceId);

    // Fetch all orders for this cycle
    const orders = await Order.findAll({
      where: { remittanceId: remittanceIds },
      raw: true,
    });

    // CSV header
    let csv =
      "Cycle Date,Order ID,AWB,Created At,COD Amount,Shipping Charge,Service Fee,Net Amount\n";

    // Add ONE UNIQUE ROW per order
    orders.forEach((o) => {
      const codAmount = Number(o.subtotal || 0) - Number(o.shippingAmount || 0);
      const shippingAmount = Number(o.shippingAmount || 0);
      const serviceFee = Number(o.commissionAmount || 0);
      const netAmount = codAmount - (shippingAmount + serviceFee);

      csv += `${cycleDate},${o.orderNumber},${o.awb_number},${o.createdAt},${codAmount},${shippingAmount},${serviceFee},${netAmount}\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="remittance-unique-${sellerId}-${cycleDate}.csv"`
    );

    return res.send(csv);
  } catch (err) {
    console.error("CSV download error:", err);
    return res.status(500).send("Failed to generate CSV");
  }
};

exports.getRemittanceDetails = async (req, res) => {
  try {
    const remittanceId = req.params.remittanceId;

    // 1️⃣ Fetch remittance summary
    const remittance = await SellerRemittance.findOne({
      where: { remittanceId },
    });

    if (!remittance) {
      return res.json({ success: false, message: "Remittance not found" });
    }

    // 2️⃣ COD Remittance = Orders where payment_method = COD
    const codOrders = await Order.findAll({
      where: {
        remittance_id: remittanceId,
        payment_method: "COD",
      },
      attributes: ["id", "order_number", "awb_number", "total_amount"],
    });

    // 3️⃣ Shipping Charges
    const shippingOrders = await Order.findAll({
      where: { remittance_id: remittanceId },
      attributes: ["id", "order_number", "shipping_amount"],
    });

    // 4️⃣ Service Fee / Commission
    const commissionOrders = await Order.findAll({
      where: { remittance_id: remittanceId },
      attributes: ["id", "order_number", "commission_amount"],
    });

    // 5️⃣ Clean response structure
    return res.json({
      success: true,
      remittance,
      codItems: codOrders.map((o) => ({
        orderId: o.id,
        orderNumber: o.order_number,
        awb: o.awb_number,
        amount: Number(o.total_amount),
      })),
      shippingItems: shippingOrders.map((o) => ({
        orderId: o.id,
        orderNumber: o.order_number,
        amount: Number(o.shipping_amount),
      })),
      serviceItems: commissionOrders.map((o) => ({
        orderId: o.id,
        orderNumber: o.order_number,
        amount: Number(o.commission_amount),
      })),
    });
  } catch (err) {
    console.error("Remittance Details Error:", err);
    return res.status(500).json({ success: false, message: "Server Error" });
  }
};
// GET /api/orders/remittance/pending-by-remittance/:remittanceId
exports.getPendingByRemittance = async (req, res) => {
  try {
    const { remittanceId } = req.query;

    const rem = await SellerRemittance.findOne({
      where: { remittanceId },
    });

    if (!rem) {
      return res.json({
        success: false,
        message: "Invalid remittance ID",
      });
    }

    // Fetch all orders under this remittance
    const orders = await Order.findAll({
      where: { remittanceId },
    });

    // ---- FIXED FIELD NAMES (CAMELCASE) ----
    const totalAmount = orders.reduce(
      (s, o) => s + Number(o.totalAmount || 0),
      0
    );

    const totalExpenses = orders.reduce(
      (s, o) =>
        s +
        Number(o.taxAmount || 0) +
        Number(o.shippingAmount || 0) +
        Number(o.discountAmount || 0) +
        Number(o.commissionAmount || 0) +
        Number(o.vendorAmount || 0),
      0
    );

    const pending = totalAmount - totalExpenses;

    return res.json({
      success: true,
      ordersCount: orders.length,
      pendingPayout: pending,
      cycleRange: rem.cycleDate,
      remittanceId,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
};
