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
  validateOrigin,
} = require("../../lib/mpesa");

const SANDBOX_DEPOSIT_AMOUNT = 10000;

function sendError(res, error) {
  if (error instanceof RequestValidationError) {
    return res.status(400).json({ error: error.message });
  }
  if (error instanceof ConfigurationError) {
    console.error("M-Pesa configuration error:", error.message);
    return res.status(503).json({
      error: "Property sandbox checkout is not configured yet.",
    });
  }
  if (error instanceof MpesaApiError) {
    console.error("M-Pesa sandbox request failed:", error.message);
    return res.status(502).json({
      error: "Safaricom could not start the sandbox prompt. Please try again.",
    });
  }
  console.error(
    "Unexpected M-Pesa sandbox checkout error:",
    error instanceof Error ? error.constructor.name : typeof error
  );
  return res.status(500).json({ error: "The sandbox prompt could not be started." });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST to start a sandbox prompt." });
  }

  try {
    const config = getConfig();
    validateOrigin(req, config);
    if (
      process.env.PROPERTY_STK_ENABLED !== "true" ||
      config.environment !== "sandbox"
    ) {
      return res.status(503).json({
        error: "Property STK is available only as an explicitly enabled sandbox test.",
      });
    }

    const body = readBody(req);
    if (!body) {
      throw new RequestValidationError("Send the test phone number as JSON.");
    }
    const phone = normalizePhone(body.phone);
    if (!phone) {
      throw new RequestValidationError(
        "Enter a valid Kenyan M-Pesa number, such as 0712 345 678."
      );
    }
    if (!allowPhoneAttempt(phone, config)) {
      return res.status(429).json({
        error: "Too many prompts were sent to this number. Please try again in 15 minutes.",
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
        Amount: SANDBOX_DEPOSIT_AMOUNT,
        PartyA: phone,
        PartyB: config.shortcode,
        PhoneNumber: phone,
        CallBackURL: config.callbackUrl,
        AccountReference: `TEST${randomBytes(3).toString("hex").toUpperCase()}`,
        TransactionDesc: "PROP SANDBOX",
      }
    );

    if (
      String(response.ResponseCode) !== "0" ||
      typeof response.CheckoutRequestID !== "string" ||
      !/^[A-Za-z0-9._-]{5,128}$/.test(response.CheckoutRequestID)
    ) {
      throw new MpesaApiError("Safaricom did not accept the sandbox prompt.");
    }

    return res.status(200).json({
      orderToken: createOrderToken(
        { checkoutRequestId: response.CheckoutRequestID },
        config.tokenSecret
      ),
      testMode: true,
    });
  } catch (error) {
    return sendError(res, error);
  }
};
