const {
  ConfigurationError,
  MpesaApiError,
  RequestValidationError,
  authenticatedRequest,
  getAccessToken,
  getConfig,
  paymentPassword,
  readBody,
  readOrderToken,
  timestampForNairobi,
  validateOrigin,
} = require("../../lib/mpesa");

function sendError(res, error) {
  if (error instanceof RequestValidationError) {
    return res.status(400).json({ error: error.message });
  }
  if (error instanceof ConfigurationError) {
    console.error("M-Pesa configuration error:", error.message);
    return res.status(503).json({ error: "Payment verification is unavailable." });
  }
  if (error instanceof MpesaApiError) {
    console.error("M-Pesa payment verification failed:", error.message);
    return res.status(502).json({
      error: "Safaricom could not verify the payment. Please try checking again.",
    });
  }
  console.error("Unexpected M-Pesa verification error.");
  return res.status(500).json({ error: "Payment verification could not be completed." });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST to check payment status." });
  }

  try {
    const config = getConfig();
    validateOrigin(req, config);
    const body = readBody(req);
    const order = readOrderToken(body?.orderToken, config.tokenSecret);
    if (!order) {
      throw new RequestValidationError(
        "This payment check has expired or is invalid. Start checkout again if needed."
      );
    }

    const timestamp = timestampForNairobi();
    const accessToken = await getAccessToken(config);
    const response = await authenticatedRequest(
      config,
      accessToken,
      "/mpesa/stkpushquery/v1/query",
      {
        BusinessShortCode: config.shortcode,
        Password: paymentPassword(config, timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: order.checkoutRequestId,
      }
    );

    if (String(response.ResponseCode) !== "0") {
      throw new MpesaApiError("Safaricom did not accept the payment status query.");
    }

    if (response.ResultCode === 0 || response.ResultCode === "0") {
      return res.status(200).json({ status: "paid" });
    }
    if (/^\d+$/.test(String(response.ResultCode ?? ""))) {
      return res.status(200).json({ status: "failed" });
    }
    return res.status(200).json({ status: "pending" });
  } catch (error) {
    return sendError(res, error);
  }
};
