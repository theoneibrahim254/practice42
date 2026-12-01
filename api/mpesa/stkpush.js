const { randomBytes } = require("node:crypto");
const {
  ConfigurationError,
  MpesaApiError,
  RequestValidationError,
  allowPhoneAttempt,
  authenticatedRequest,
  createOrderToken,
  getAccessToken,
  getConfig,
  normalizePhone,
  paymentPassword,
  readBody,
  timestampForNairobi,
  validateDonationAmount,
  validateOrigin,
} = require("../../lib/mpesa");

function sendError(res, error) {
  if (error instanceof RequestValidationError) {
    return res.status(400).json({ error: error.message });
  }
  if (error instanceof ConfigurationError) {
    console.error("M-Pesa configuration error:", error.message);
    return res.status(503).json({
      error: "Donation checkout is not configured yet. Please try again later.",
    });
  }
  if (error instanceof MpesaApiError) {
    console.error("M-Pesa request failed:", error.message);
    return res.status(502).json({
      error: "Safaricom could not start the payment prompt. Please try again.",
    });
  }
  console.error("Unexpected M-Pesa checkout error.");
  return res.status(500).json({ error: "M-Pesa checkout could not be completed." });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST to start a payment." });
  }

  try {
    const config = getConfig();
    validateOrigin(req, config);
    if (!config.donationsEnabled) {
      return res.status(503).json({
        error: "Donation payments are not open yet. Please check back soon.",
      });
    }
    const body = readBody(req);
    if (!body) {
      throw new RequestValidationError("Send checkout details as JSON.");
    }

    const phone = normalizePhone(body.phone);
    if (!phone) {
      throw new RequestValidationError(
        "Enter a valid Kenyan M-Pesa number, such as 0712 345 678."
      );
    }
    const amount = validateDonationAmount(body.amount);
    if (!allowPhoneAttempt(phone, config)) {
      return res.status(429).json({
        error: "Too many payment prompts were sent to this number. Please try again in 15 minutes.",
      });
    }

    const accessToken = await getAccessToken(config);
    const timestamp = timestampForNairobi();
    const response = await authenticatedRequest(
      config,
      accessToken,
      "/mpesa/stkpush/v1/processrequest",
      {
        BusinessShortCode: config.shortcode,
        Password: paymentPassword(config, timestamp),
        Timestamp: timestamp,
        TransactionType: config.transactionType,
        Amount: amount,
        PartyA: phone,
        PartyB: config.shortcode,
        PhoneNumber: phone,
        CallBackURL: config.callbackUrl,
        AccountReference: `HURUMA${randomBytes(3).toString("hex").toUpperCase()}`,
        TransactionDesc: "HURUMA DONATE",
      }
    );

    if (
      String(response.ResponseCode) !== "0" ||
      typeof response.CheckoutRequestID !== "string" ||
      !/^[A-Za-z0-9._-]{5,128}$/.test(response.CheckoutRequestID)
    ) {
      throw new MpesaApiError("Safaricom did not accept the M-Pesa prompt.");
    }

    return res.status(200).json({
      orderToken: createOrderToken(
        { checkoutRequestId: response.CheckoutRequestID },
        config.tokenSecret
      ),
      testMode: config.environment === "sandbox",
    });
  } catch (error) {
    return sendError(res, error);
  }
};
