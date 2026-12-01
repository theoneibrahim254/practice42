const { ConfigurationError, getConfig } = require("../../lib/mpesa");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Use GET to check donation availability." });
  }

  try {
    const config = getConfig();
    return res.status(200).json({
      donationsEnabled: config.donationsEnabled,
      testMode: config.environment === "sandbox",
    });
  } catch (error) {
    if (error instanceof ConfigurationError) {
      console.error("M-Pesa configuration error:", error.message);
      return res.status(503).json({
        donationsEnabled: false,
        error: "Donation payment setup is unavailable.",
      });
    }
    throw error;
  }
};
