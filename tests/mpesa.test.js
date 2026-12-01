const test = require("node:test");
const assert = require("node:assert/strict");
const stkPushHandler = require("../api/mpesa/stkpush");
const {
  allowPhoneAttempt,
  createOrderToken,
  getConfig,
  normalizePhone,
  paymentPassword,
  readOrderToken,
  timestampForNairobi,
  validateDonationAmount,
} = require("../lib/mpesa");

const config = { tokenSecret: "a".repeat(32), shortcode: "174379", passkey: "test-passkey" };
const environmentKeys = [
  "MPESA_ENV",
  "MPESA_BUSINESS_SHORTCODE",
  "MPESA_TRANSACTION_TYPE",
  "MPESA_CONSUMER_KEY",
  "MPESA_CONSUMER_SECRET",
  "MPESA_PASSKEY",
  "MPESA_CHECKOUT_TOKEN_SECRET",
  "DONATIONS_ENABLED",
  "SITE_URL",
  "MPESA_CALLBACK_URL",
];

function withEnvironment(values, callback) {
  const original = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]])
  );
  for (const key of environmentKeys) delete process.env[key];
  Object.assign(process.env, values);
  try {
    return callback();
  } finally {
    for (const key of environmentKeys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

test("normalizes valid Kenyan M-Pesa numbers", () => {
  assert.equal(normalizePhone("0712 345 678"), "254712345678");
  assert.equal(normalizePhone("+254 712 345 678"), "254712345678");
  assert.equal(normalizePhone("0112-345-678"), "254112345678");
  assert.equal(normalizePhone("0612 345 678"), null);
});

test("validates donor-entered amounts at the configured minimum and maximum", () => {
  assert.equal(validateDonationAmount(10), 10);
  assert.equal(validateDonationAmount(250000), 250000);
  assert.throws(() => validateDonationAmount(9), /minimum donation is KSh 10/);
  assert.throws(() => validateDonationAmount(250001), /limited to KSh 250,000/);
  assert.throws(() => validateDonationAmount(10.5), /whole donation amount/);
  assert.throws(() => validateDonationAmount("100"), /whole donation amount/);
});

test("keeps donation STK pushes disabled unless explicitly enabled", () => {
  withEnvironment(
    {
      MPESA_ENV: "sandbox",
      MPESA_CONSUMER_KEY: "sandbox-key",
      MPESA_CONSUMER_SECRET: "sandbox-secret",
      MPESA_PASSKEY: "sandbox-passkey",
      MPESA_CHECKOUT_TOKEN_SECRET: "s".repeat(32),
      SITE_URL: "https://everyday.example",
      MPESA_CALLBACK_URL: "https://everyday.example/api/mpesa/callback",
      DONATIONS_ENABLED: "false",
    },
    () => {
      const response = {
        headers: {},
        setHeader(name, value) { this.headers[name] = value; },
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      const result = stkPushHandler(
        {
          method: "POST",
          headers: { origin: "https://everyday.example" },
          body: { amount: 100, phone: "0712345678" },
        },
        response
      );
      assert.equal(response.statusCode, 503);
      assert.match(response.body.error, /not open yet/);
      return result;
    }
  );
});

test("signs a time-limited checkout token and rejects tampering or expiry", () => {
  const now = 1_800_000_000_000;
  const token = createOrderToken({ checkoutRequestId: "ws_CO_test-123456" }, config.tokenSecret, now);
  assert.equal(readOrderToken(token, config.tokenSecret, now).checkoutRequestId, "ws_CO_test-123456");
  const [encoded, signature] = token.split(".");
  const tampered = `${encoded}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
  assert.equal(readOrderToken(tampered, config.tokenSecret, now), null);
  assert.equal(readOrderToken(token, "b".repeat(32), now), null);
  assert.equal(readOrderToken(token, config.tokenSecret, now + 2 * 60 * 60 * 1000), null);
});

test("enforces a per-phone limit on M-Pesa prompts", () => {
  const now = 1_800_000_000_000;
  assert.equal(allowPhoneAttempt("254712345678", config, now), true);
  assert.equal(allowPhoneAttempt("254712345678", config, now + 1), true);
  assert.equal(allowPhoneAttempt("254712345678", config, now + 2), true);
  assert.equal(allowPhoneAttempt("254712345678", config, now + 3), false);
  assert.equal(allowPhoneAttempt("254712345678", config, now + 16 * 60 * 1000), true);
});

test("generates a Daraja Nairobi timestamp and STK password", () => {
  const date = new Date("2026-11-20T10:21:43.000Z");
  const timestamp = timestampForNairobi(date);
  assert.match(timestamp, /^\d{14}$/);
  assert.equal(paymentPassword(config, timestamp), Buffer.from(`174379test-passkey${timestamp}`).toString("base64"));
});

test("accepts a sandbox configuration and rejects the test shortcode in production", () => {
  const settings = {
    MPESA_CONSUMER_KEY: "sandbox-key",
    MPESA_CONSUMER_SECRET: "sandbox-secret",
    MPESA_PASSKEY: "sandbox-passkey",
    MPESA_CHECKOUT_TOKEN_SECRET: "s".repeat(32),
    SITE_URL: "https://everyday.example",
    MPESA_CALLBACK_URL: "https://everyday.example/api/mpesa/callback",
  };
  const sandbox = withEnvironment(
    { ...settings, MPESA_ENV: "sandbox" },
    () => getConfig()
  );
  assert.equal(sandbox.shortcode, "174379");
  assert.equal(sandbox.environment, "sandbox");
  assert.equal(sandbox.donationsEnabled, false);

  const enabled = withEnvironment(
    { ...settings, MPESA_ENV: "sandbox", DONATIONS_ENABLED: "true" },
    () => getConfig()
  );
  assert.equal(enabled.donationsEnabled, true);

  assert.throws(
    () =>
      withEnvironment(
        {
          ...settings,
          MPESA_ENV: "production",
          MPESA_BUSINESS_SHORTCODE: "174379",
        },
        () => getConfig()
      ),
    /cannot be used for production/
  );
});
