const axios = require("axios");
const { fetchShiprocketToken } = require("./shiprocketAuth");
const db = require("../models");
const DEFAULT_BASE =
  process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in";

/**
 * Fetch available courier companies (serviceability) from Shiprocket.
 *
 * params: {
 *   pickup_postcode: string|number,
 *   delivery_postcode: string|number,
 *   cod: boolean|0|1,
 *   weight: number (kg),
 *   length?: number,
 *   breadth?: number,
 *   height?: number,
 *   declared_value?: number
 * }
 *
 * Returns Shiprocket response object on success, or { error, status, data } on failure.
 */
function calculateVolumetricWeight(l, b, h) {
  return (l * b * h) / 5000;
}
const normalizeShiprocketAddress = (address = "") => {
  const hasNumber = /\d/.test(address);

  if (!hasNumber) {
    return `House No 1, ${address}`;
  }

  return address;
};

async function fetchShiprocketServiceability({
  pickup_postcode,
  delivery_postcode,
  cod = false,
  weight,
  length,
  breadth,
  height,
  declared_value,
} = {}) {
  console.log(
    "pickup_postcode",
    pickup_postcode,
    delivery_postcode,
    cod,
    weight,
    length,
    breadth,
    height,
    declared_value
  );
  try {
    if (!pickup_postcode || !delivery_postcode) {
      return { error: "pickup_postcode_and_delivery_postcode_required" };
    }

    // Get JWT token (will use env token fallback inside fetchShiprocketToken)
    const token = await fetchShiprocketToken();
    if (!token || typeof token !== "string") {
      return { error: "no_shiprocket_token" };
    }

    const codFlag = Number(Boolean(cod)) ? 1 : 0;
    const qs = new URLSearchParams({
      pickup_postcode: String(pickup_postcode),
      delivery_postcode: String(delivery_postcode),
      cod: String(codFlag),
      weight: String(weight || 1),
    });

    // Some Shiprocket instances accept optional query params; append if present
    if (length) qs.append("length", String(length));
    if (breadth) qs.append("breadth", String(breadth));
    if (height) qs.append("height", String(height));
    if (declared_value !== undefined && declared_value !== null)
      qs.append("declared_value", String(declared_value));

    const url = `${DEFAULT_BASE}/v1/external/courier/serviceability/?${qs.toString()}`;

    const resp = await axios.get(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      timeout: 15000,
    });

    // Return the raw response data so caller can inspect shape
    return resp.data;
  } catch (err) {
    // Normalize error
    const status = err.response?.status || null;
    const data = err.response?.data || null;
    console.error(
      "fetchShiprocketServiceability error:",
      status,
      data || err.message
    );
    return { error: err.message || "request_failed", status, data };
  }
}

async function cancelShiprocketOrder(orderIds) {
  try {
    // Ensure orderIds is an array
    const ids = Array.isArray(orderIds) ? orderIds : [orderIds];

    if (!ids || ids.length === 0) {
      return { error: "No order IDs provided", status: 400 };
    }

    // Obtain token (env token allowed as fallback)
    let token = process.env.SHIPROCKET_API_TOKEN || null;
    const looksLikeJWT = (t) =>
      typeof t === "string" && t.split(".").length === 3;

    if (!looksLikeJWT(token)) {
      token = await fetchShiprocketToken();
      if (!looksLikeJWT(token)) {
        console.error("Failed to obtain valid Shiprocket JWT token");
        return { error: "Invalid token", status: 401 };
      }
    }

    const baseUrl =
      process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in";

    const payload = {
      ids: ids,
    };

    console.log("Cancelling Shiprocket orders:", payload);

    const url = `${baseUrl}/v1/external/orders/cancel`;
    const resp = await axios.post(url, payload, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      timeout: 20000,
    });

    console.log("Shiprocket cancel response:", resp.data);
    return resp.data;
  } catch (err) {
    console.error(
      "Shiprocket cancel error:",
      err.response?.data || err.message || err
    );
    return err.response?.data || { error: err.message || err };
  }
}
async function getOrderServiceability(req, res) {
  try {
    const orderId = req.params.id;
    const delivery = req.query.delivery;
    const weight = Number(req.query.weight);

    if (!delivery || !weight) {
      return res.status(400).json({
        success: false,
        message: "delivery pincode and weight required",
      });
    }

    const order = await db.Order.findByPk(orderId, {
      include: ["store"],
    });

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    // 🔥 Resolve pickup pincode via Shiprocket pickup API
    const pickupPincode = await getPickupPincodeBySlug(order.store.slug);

    const service = await fetchShiprocketServiceability({
      pickup_postcode: pickupPincode,
      delivery_postcode: delivery,
      cod: order.payment?.method === "cod",
      weight,
      declared_value: Number(order.payment?.totalAmount || 0),
    });
    console.log(
      "Serviceability Result:",
      pickupPincode,
      service?.data?.available_courier_companies
    );

    return res.json({
      success: true,
      pickup: pickupPincode,
      delivery,
      weight,
      couriers: service?.data?.available_courier_companies || [],
    });
  } catch (err) {
    console.error("Serviceability Error:", err.message);
    return res.status(500).json({
      success: false,
      message: err.message || "Serviceability failed",
    });
  }
}
async function assignCourierAndGenerateAwb(req, res) {
  try {
    const { id } = req.params; // orderId
    const { courier_id, shipment_id } = req.body;
    if (!shipment_id) {
      return res.status(400).json({
        success: false,
        message: "shipment_id is required",
      });
    }

    const token = await fetchShiprocketToken();
    if (!token) {
      return res
        .status(400)
        .json({ success: false, message: "No Shiprocket token" });
    }

    const url = `${DEFAULT_BASE}/v1/external/courier/assign/awb`;

    const resp = await axios.post(
      url,
      {
        courier_id,
        shipment_id,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );
    console.log("AWB Assignment Response:", resp.data);

    const respData = resp.data || {};
    // Shiprocket sometimes returns awb_assign_status at top-level
    const awbAssignStatus =
      respData.awb_assign_status ?? respData.response?.data?.awb_assign_status;
    const awbAssignError =
      respData.response?.data?.awb_assign_error || respData.awb_assign_error;

    // If Shiprocket indicates assignment failed, forward exact message
    if (awbAssignStatus === 0 || awbAssignStatus === "0") {
      return res.status(400).json({
        success: false,
        message: awbAssignError || "AWB assignment failed",
        shiprocket: respData,
      });
    }

    // Normalise AWB data (when present under response.data)
    const awbData = respData.response?.data || respData;

    // Ensure required fields exist before attempting DB write
    if (!awbData || !awbData.shipment_id || !awbData.courier_company_id) {
      return res.status(400).json({
        success: false,
        message: awbAssignError || "AWB assignment returned incomplete data",
        shiprocket: respData,
      });
    }

    // Persist assignment
    const saved = await db.CourierAssignment.create({
      orderId: req.params.id,
      shipmentId: awbData.shipment_id,
      courierCompanyId: awbData.courier_company_id,
      courierName: awbData.courier_name,
      awbCode: awbData.awb_code,
      appliedWeight: awbData.applied_weight,
      assignedAt: new Date(),
      shiprocketOrderId: awbData?.order_id,
      shiprocketShipmentId: awbData.shipment_id,
      assignmentStatus: "assigned",
    });
    await db.Order.update({ status: "assigned" }, { where: { id } });

    return res.status(200).json({
      success: true,
      message: "AWB Assigned Successfully",
      assignment: saved,
      shiprocketResponse: awbData,
    });
  } catch (err) {
    console.error("AWB ERROR:", err.response?.data || err);
    return res.status(500).json({
      success: false,
      message: "Failed to assign AWB",
      error: err.response?.data || err,
    });
  }
}
async function getPickupPincodeBySlug(storeSlug) {
  const token = await fetchShiprocketToken();
  if (!token) throw new Error("Shiprocket token missing");

  const resp = await axios.get(
    `${DEFAULT_BASE}/v1/external/settings/company/pickup`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const locations = resp.data?.data?.shipping_address || [];

  const matched = locations.find((loc) => loc.pickup_location === storeSlug);

  if (!matched) {
    throw new Error(`Pickup location not found for slug: ${storeSlug}`);
  }

  return matched.pin_code;
}
async function generateShiprocketLabel(req, res) {
  try {
    const { shiprocketShipmentId } = req.body;

    if (!shiprocketShipmentId) {
      return res.status(400).json({
        success: false,
        message: "shiprocketShipmentId is required",
      });
    }

    const token = await fetchShiprocketToken();
    if (!token) {
      return res.status(401).json({ message: "Shiprocket token missing" });
    }

    // 1️⃣ Ask Shiprocket to generate label (JSON response)
    const generateResp = await axios.post(
      `${DEFAULT_BASE}/v1/external/courier/generate/label`,
      {
        shipment_id: [shiprocketShipmentId],
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    const labelUrl =
      generateResp.data?.label_url || generateResp.data?.data?.label_url;

    if (!labelUrl) {
      return res.status(500).json({
        success: false,
        message: "Label URL not returned by Shiprocket",
        shiprocket: generateResp.data,
      });
    }

    // 2️⃣ Download ACTUAL PDF from label_url
    const pdfResp = await axios.get(labelUrl, {
      responseType: "arraybuffer",
    });

    // 3️⃣ Send real PDF bytes to frontend
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=label-${shiprocketShipmentId}.pdf`
    );

    return res.send(Buffer.from(pdfResp.data));
  } catch (error) {
    console.error(
      "Shiprocket Label Error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: "Failed to generate Shiprocket label",
    });
  }
}
async function scheduleShiprocketPickup(req, res) {
  try {
    const { shiprocketShipmentId, pickup_date, retry } = req.body;

    if (!shiprocketShipmentId) {
      return res.status(400).json({
        success: false,
        message: "shiprocketShipmentId is required",
      });
    }

    const token = await fetchShiprocketToken();
    if (!token) {
      return res.status(401).json({ message: "Shiprocket token missing" });
    }

    const payload = {
      shipment_id: [shiprocketShipmentId],
    };

    if (pickup_date) payload.pickup_date = [pickup_date];
    if (retry) payload.status = "retry";

    const response = await axios.post(
      `${DEFAULT_BASE}/v1/external/courier/generate/pickup`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    // 🔥 UPDATE DB
    await db.CourierAssignment.update(
      {
        pickupStatus: "scheduled",
        pickupDate: pickup_date || null,
        pickupRequestedAt: new Date(),
        pickupResponse: response.data,
      },
      {
        where: {
          shiprocketShipmentId,
        },
      }
    );
    await db.Order.update(
      { status: "packaging" },
      { where: { shiprocketShipmentId } }
    );

    return res.json({
      success: true,
      message: "Pickup scheduled successfully",
      pickup_status: "scheduled",
    });
  } catch (error) {
    console.error(
      "Schedule Pickup Error:",
      error.response?.data || error.message
    );

    // 🔥 Persist failure
    if (req.body?.shiprocketShipmentId) {
      await db.CourierAssignment.update(
        {
          pickupStatus: "failed",
          pickupRequestedAt: new Date(),
          pickupResponse: error.response?.data || error.message,
        },
        {
          where: {
            shiprocketShipmentId: req.body.shiprocketShipmentId,
          },
        }
      );
    }

    return res.status(500).json({
      success: false,
      message:
        error.response?.data?.message || "Failed to schedule Shiprocket pickup",
    });
  }
}
async function addShiprocketPickupLocation(store) {
  try {
    const token = await fetchShiprocketToken();
    if (!token) {
      return { error: "Shiprocket token missing" };
    }

    const payload = {
      pickup_location: store.slug, // ⭐ IMPORTANT
      name: store.name,
      email: store.email,
      phone: store.phone,
      address: normalizeShiprocketAddress(store.address),
      address_2: "",
      city: store.city,
      state: store.state,
      country: store.country || "India",
      pin_code: store.postal_code,
    };

    console.log("📦 Creating Shiprocket pickup:", payload);

    const resp = await axios.post(
      `${DEFAULT_BASE}/v1/external/settings/company/addpickup`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      }
    );

    console.log("✅ Shiprocket pickup created:", resp.data);
    return resp.data;
  } catch (err) {
    console.error(
      "❌ Shiprocket pickup error:",
      err.response?.data || err.message
    );
    return err.response?.data || { error: err.message };
  }
}
module.exports = {
  fetchShiprocketServiceability,
  cancelShiprocketOrder,
  getOrderServiceability,
  assignCourierAndGenerateAwb,
  getPickupPincodeBySlug,
  generateShiprocketLabel,
  scheduleShiprocketPickup,
  addShiprocketPickupLocation,
};
