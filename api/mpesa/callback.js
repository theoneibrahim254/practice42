module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST for M-Pesa callbacks." });
  }

  const callback = req.body?.Body?.stkCallback;
  if (
    !callback ||
    typeof callback.CheckoutRequestID !== "string" ||
    typeof callback.MerchantRequestID !== "string"
  ) {
    return res.status(400).json({ error: "Invalid M-Pesa callback." });
  }

  // Verify payment status with Safaricom's STK Query API, not an unsigned callback.
  return res.status(200).json({ ResultCode: 0, ResultDesc: "Callback received." });
};
