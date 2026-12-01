const { createHmac, timingSafeEqual } = require("node:crypto");

const PRODUCTS = Object.freeze({
  headphones: { name: "Good Mood Headphones", price: 3900 },
  speaker: { name: "Pocket-Sized Speaker", price: 2800 },
  "desk-lamp": { name: "Little Glow Desk Lamp", price: 3400 },
  earbuds: { name: "Everyday Earbuds", price: 2400 },
  "cutting-board": { name: "Sunday Chopping Board", price: 2200 },
  "ceramic-mugs": { name: "Slow Morning Mug Set", price: 2600 },
  "kitchen-tools": { name: "Little Kitchen Helpers", price: 1800 },
  "linen-apron": { name: "Everyday Linen Apron", price: 3200 },
  "classic-watch": { name: "The Anywhere Watch", price: 4200 },
  "gold-watch": { name: "Golden Hour Watch", price: 4800 },
  "silver-watch": { name: "Everyday Silver Watch", price: 4500 },
  "watch-case": { name: "Little Watch Travel Case", price: 1900 },
});

const API_URLS = Object.freeze({
  sandbox: "https://sandbox.safaricom.co.ke",
  production: "https://api.safaricom.co.ke",
});

const phoneAttempts = new Map();
const MAX_AMOUNT = 250000;
const MAX_ITEMS = 12;
const MAX_QUANTITY = 25;
const PHONE_ATTEMPT_WINDOW = 15 * 60 * 1000;
const MAX_PHONE_ATTEMPTS = 3;
const MAX_RATE_LIMIT_ENTRIES = 10000;

class ConfigurationError extends Error {}
class MpesaApiError extends Error {}
class RequestValidationError extends Error {}

function getConfig() {
  const environment = process.env.MPESA_ENV || "sandbox";
  const baseUrl = API_URLS[environment];
  if (!baseUrl) {
    throw new ConfigurationError("MPESA_ENV must be sandbox or production.");
  }

  const shortcode =
    process.env.MPESA_BUSINESS_SHORTCODE ||
    (environment === "sandbox" ? "174379" : "");
  const transactionType =
    process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline";
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const passkey = process.env.MPESA_PASSKEY;
  const tokenSecret = process.env.MPESA_CHECKOUT_TOKEN_SECRET;
  const siteUrlValue = process.env.SITE_URL;
  const callbackUrlValue = process.env.MPESA_CALLBACK_URL;
  const missing = [];

  if (!consumerKey) missing.push("MPESA_CONSUMER_KEY");
  if (!consumerSecret) missing.push("MPESA_CONSUMER_SECRET");
  if (!passkey) missing.push("MPESA_PASSKEY");
  if (tokenSecret && tokenSecret.length < 32) {
    throw new ConfigurationError(
      "MPESA_CHECKOUT_TOKEN_SECRET must be at least 32 characters."
    );
  }
  if (!tokenSecret) missing.push("MPESA_CHECKOUT_TOKEN_SECRET");
  if (!siteUrlValue) missing.push("SITE_URL");
  if (!callbackUrlValue) missing.push("MPESA_CALLBACK_URL");

  if (!/^\d{5,7}$/.test(shortcode)) {
    throw new ConfigurationError(
      "Set MPESA_BUSINESS_SHORTCODE to your registered PayBill or Till shortcode."
    );
  }
  if (environment === "sandbox" && shortcode !== "174379") {
    throw new ConfigurationError(
      "Use Safaricom's 174379 shortcode for sandbox payments."
    );
  }
  if (environment === "production" && shortcode === "174379") {
    throw new ConfigurationError(
      "The 174379 test shortcode cannot be used for production payments."
    );
  }
  if (
    transactionType !== "CustomerPayBillOnline" &&
    transactionType !== "CustomerBuyGoodsOnline"
  ) {
    throw new ConfigurationError(
      "MPESA_TRANSACTION_TYPE must be CustomerPayBillOnline or CustomerBuyGoodsOnline."
    );
  }
  if (missing.length) {
    throw new ConfigurationError(
      `Add the required server-side settings: ${missing.join(", ")}.`
    );
  }

  let siteUrl;
  let callbackUrl;
  try {
    siteUrl = new URL(siteUrlValue);
    callbackUrl = new URL(callbackUrlValue);
  } catch {
    throw new ConfigurationError("SITE_URL and MPESA_CALLBACK_URL must be valid URLs.");
  }

  if (
    siteUrl.protocol !== "https:" ||
    siteUrl.pathname !== "/" ||
    siteUrl.search ||
    siteUrl.hash ||
    siteUrl.username ||
    siteUrl.password ||
    callbackUrl.protocol !== "https:" ||
    callbackUrl.origin !== siteUrl.origin ||
    callbackUrl.pathname !== "/api/mpesa/callback" ||
    callbackUrl.search ||
    callbackUrl.hash ||
    callbackUrl.username ||
    callbackUrl.password
  ) {
    throw new ConfigurationError(
      "Set SITE_URL to your public HTTPS origin and MPESA_CALLBACK_URL to its /api/mpesa/callback URL."
    );
  }

  return {
    baseUrl,
    callbackUrl: callbackUrl.toString(),
    consumerKey,
    consumerSecret,
    environment,
    passkey,
    shortcode,
    siteUrl: siteUrl.origin,
    tokenSecret,
    transactionType,
  };
}

function readBody(req) {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body;
  }

  if (typeof req.body === "string" && req.body.length <= 8192) {
    try {
      const body = JSON.parse(req.body);
      return body && typeof body === "object" && !Array.isArray(body)
        ? body
        : null;
    } catch {
      return null;
    }
  }

  return null;
}

function validateOrigin(req, config) {
  const origin = req.headers.origin;
  if (typeof origin === "string" && origin !== config.siteUrl) {
    throw new RequestValidationError("This checkout request is not allowed.");
  }
}

function normalizePhone(phone) {
  if (typeof phone !== "string") return null;
  const compact = phone.trim().replace(/[\s()-]/g, "");
  if (/^0[17]\d{8}$/.test(compact)) return `254${compact.slice(1)}`;
  if (/^\+?254[17]\d{8}$/.test(compact)) return compact.replace(/^\+/, "");
  return null;
}

function validateCart(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
    throw new RequestValidationError("Your bag is empty or contains too many items.");
  }

  const seen = new Set();
  let amount = 0;
  const validatedItems = items.map((item) => {
    if (
      !item ||
      typeof item.id !== "string" ||
      !Object.hasOwn(PRODUCTS, item.id) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY ||
      seen.has(item.id)
    ) {
      throw new RequestValidationError(
        "Your bag contains an invalid product or quantity. Please refresh and try again."
      );
    }
    seen.add(item.id);
    amount += PRODUCTS[item.id].price * item.quantity;
    return { id: item.id, quantity: item.quantity };
  });

  if (!Number.isSafeInteger(amount) || amount > MAX_AMOUNT) {
    throw new RequestValidationError(
      `Checkout is limited to KSh ${MAX_AMOUNT.toLocaleString("en-KE")} per order.`
    );
  }

  return { amount, items: validatedItems };
}

function allowPhoneAttempt(phone, config, now = Date.now()) {
  for (const [key, record] of phoneAttempts) {
    if (record.expiresAt <= now) phoneAttempts.delete(key);
  }

  const phoneKey = createHmac("sha256", config.tokenSecret)
    .update(`phone:${phone}`)
    .digest("hex");
  const attempt = phoneAttempts.get(phoneKey);
  if (attempt && attempt.count >= MAX_PHONE_ATTEMPTS) return false;
  if (!attempt && phoneAttempts.size >= MAX_RATE_LIMIT_ENTRIES) return false;

  phoneAttempts.set(phoneKey, {
    count: (attempt?.count || 0) + 1,
    expiresAt: now + PHONE_ATTEMPT_WINDOW,
  });
  return true;
}

function timestampForNairobi(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value])
  );
  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

function createPassword(shortcode, passkey, timestamp) {
  return Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
}

function createOrderToken(payload, secret, now = Date.now()) {
  const encoded = Buffer.from(
    JSON.stringify({
      checkoutRequestId: payload.checkoutRequestId,
      expiresAt: now + 2 * 60 * 60 * 1000,
    })
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function readOrderToken(token, secret, now = Date.now()) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (
    parts.length !== 2 ||
    !/^[A-Za-z0-9_-]+$/.test(parts[0]) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[1])
  ) {
    return null;
  }

  const expected = createHmac("sha256", secret)
    .update(parts[0])
    .digest();
  let actual;
  try {
    actual = Buffer.from(parts[1], "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !payload ||
    typeof payload.checkoutRequestId !== "string" ||
    !/^[A-Za-z0-9._-]{5,128}$/.test(payload.checkoutRequestId) ||
    !Number.isSafeInteger(payload.expiresAt) ||
    payload.expiresAt <= now ||
    payload.expiresAt > now + 2 * 60 * 60 * 1000
  ) {
    return null;
  }
  return payload;
}

async function fetchSafaricom(url, options) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new MpesaApiError("Could not connect to Safaricom M-Pesa.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new MpesaApiError("Safaricom returned an invalid response.");
  }

  if (!response.ok || !payload || typeof payload !== "object") {
    throw new MpesaApiError(
      `Safaricom M-Pesa returned HTTP ${response.status}.`
    );
  }
  return payload;
}

let cachedAccessToken = "";
let cachedAccessTokenExpiresAt = 0;

async function getAccessToken(config) {
  if (cachedAccessToken && cachedAccessTokenExpiresAt > Date.now() + 30000) {
    return cachedAccessToken;
  }

  const credentials = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`
  ).toString("base64");
  const payload = await fetchSafaricom(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: "GET",
      headers: { Authorization: `Basic ${credentials}`, Accept: "application/json" },
    }
  );
  if (typeof payload.access_token !== "string" || !payload.access_token) {
    throw new MpesaApiError("Safaricom did not return an access token.");
  }

  const expiresIn = Number.parseInt(payload.expires_in, 10);
  cachedAccessToken = payload.access_token;
  cachedAccessTokenExpiresAt =
    Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000;
  return cachedAccessToken;
}

async function authenticatedRequest(config, token, path, body) {
  return fetchSafaricom(`${config.baseUrl}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

function paymentPassword(config, timestamp) {
  return createPassword(config.shortcode, config.passkey, timestamp);
}

module.exports = {
  ConfigurationError,
  MAX_AMOUNT,
  MpesaApiError,
  PRODUCTS,
  RequestValidationError,
  allowPhoneAttempt,
  authenticatedRequest,
  createOrderToken,
  getAccessToken,
  getConfig,
  normalizePhone,
  paymentPassword,
  readBody,
  readOrderToken,
  timestampForNairobi,
  validateCart,
  validateOrigin,
};
