const test = require("node:test");
const assert = require("node:assert/strict");
const {
  allowPhoneAttempt,
  createOrderToken,
  getConfig,
  normalizePhone,
  paymentPassword,
  readOrderToken,
  timestampForNairobi,
  validateCart,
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

test("calculates checkout totals from the server-side product catalogue", () => {
  const checkout = validateCart([
    { id: "headphones", quantity: 1, price: 1 },
    { id: "kitchen-tools", quantity: 2 },
  ]);
  assert.equal(checkout.amount, 7500);
  assert.equal(checkout.items.length, 2);
});

test("rejects manipulated, duplicate, empty, and oversized carts", () => {
  assert.throws(() => validateCart([]), /empty or contains too many/);
  assert.throws(
    () => validateCart([{ id: "headphones", quantity: 1 }, { id: "headphones", quantity: 1 }]),
    /invalid product or quantity/
  );
  assert.throws(() => validateCart([{ id: "headphones", quantity: 26 }]), /invalid product or quantity/);
  assert.throws(
    () => validateCart([{ id: "unknown", quantity: 1 }]),
    /invalid product or quantity/
  );
  assert.throws(
    () => validateCart([
      { id: "gold-watch", quantity: 25 },
      { id: "silver-watch", quantity: 25 },
      { id: "classic-watch", quantity: 25 },
    ]),
    /limited to KSh/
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
