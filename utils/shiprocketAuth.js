const axios = require("axios");

let _shiprocketToken = null;
let _shiprocketTokenExpiry = 0;

async function fetchShiprocketToken() {
  const baseUrl =
    process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in";
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;

  if (!email || !password) {
    console.warn(
      "Shiprocket email/password not set; expecting SHIPROCKET_API_TOKEN in env"
    );
    return process.env.SHIPROCKET_API_TOKEN || null;
  }

  // reuse cached if not expired (with 60s safety)
  if (_shiprocketToken && Date.now() < _shiprocketTokenExpiry - 60000) {
    return _shiprocketToken;
  }

  try {
    const resp = await axios.post(
      `${baseUrl}/v1/external/auth/login`,
      {
        email,
        password,
      },
      {
        headers: { "Content-Type": "application/json" },
        timeout: 10000,
      }
    );

    // Shiprocket returns {token: "<jwt>"} or similar — inspect resp.data
    const token =
      resp.data?.token ||
      resp.data?.data?.token ||
      resp.data?.data?.access_token ||
      resp.data?.access_token;
    if (!token) {
      console.error("Shiprocket auth response missing token:", resp.data);
      return null;
    }

    _shiprocketToken = token;

    // try to decode expiry from JWT (optional) — fallback to 30 minutes
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(
          Buffer.from(parts[1], "base64").toString("utf8")
        );
        if (payload && payload.exp) {
          _shiprocketTokenExpiry = payload.exp * 1000;
        } else {
          _shiprocketTokenExpiry = Date.now() + 30 * 60 * 1000;
        }
      } else {
        _shiprocketTokenExpiry = Date.now() + 30 * 60 * 1000;
      }
    } catch (e) {
      _shiprocketTokenExpiry = Date.now() + 30 * 60 * 1000;
    }

    return _shiprocketToken;
  } catch (err) {
    console.error(
      "Failed to fetch Shiprocket token:",
      err.response?.data || err.message
    );
    return null;
  }
}

module.exports = { fetchShiprocketToken };
