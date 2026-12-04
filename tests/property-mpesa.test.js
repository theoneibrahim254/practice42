const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/mpesa/property-stkpush");

const environmentKeys = [
  "MPESA_ENV",
  "MPESA_BUSINESS_SHORTCODE",
  "MPESA_TRANSACTION_TYPE",
  "MPESA_CONSUMER_KEY",
  "MPESA_CONSUMER_SECRET",
  "MPESA_PASSKEY",
  "MPESA_CHECKOUT_TOKEN_SECRET",
  "PROPERTY_STK_ENABLED",
  "SITE_URL",
  "MPESA_CALLBACK_URL",
];
const sandboxSettings = {
  MPESA_ENV: "sandbox",
  MPESA_BUSINESS_SHORTCODE: "174379",
  MPESA_CONSUMER_KEY: "sandbox-key",
  MPESA_CONSUMER_SECRET: "sandbox-secret",
  MPESA_PASSKEY: "sandbox-passkey",
  MPESA_CHECKOUT_TOKEN_SECRET: "s".repeat(32),
  SITE_URL: "https://property.example",
  MPESA_CALLBACK_URL: "https://property.example/api/mpesa/callback",
};

async function withEnvironment(values, callback) {
  const original = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]])
  );
  for (const key of environmentKeys) delete process.env[key];
  Object.assign(process.env, values);
  try {
    return await callback();
  } finally {
    for (const key of environmentKeys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function createRequest(body) {
  return {
    method: "POST",
    headers: { origin: "https://property.example" },
    body,
  };
}

test("keeps the property STK endpoint disabled unless sandbox is explicitly enabled", async () => {
  await withEnvironment(sandboxSettings, async () => {
    const response = createResponse();
    await handler(createRequest({ phone: "0712345678" }), response);
    assert.equal(response.statusCode, 503);
    assert.match(response.body.error, /sandbox test/);
  });
});

test("rejects production mode even when the sandbox flag is enabled", async () => {
  await withEnvironment(
    {
      ...sandboxSettings,
      MPESA_ENV: "production",
      MPESA_BUSINESS_SHORTCODE: "123456",
      PROPERTY_STK_ENABLED: "true",
    },
    async () => {
      const response = createResponse();
      await handler(createRequest({ phone: "0712345678" }), response);
      assert.equal(response.statusCode, 503);
      assert.match(response.body.error, /sandbox test/);
    }
  );
});

test("starts a fixed KSh 10,000 sandbox prompt and ignores browser-supplied amounts", async () => {
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => requests.length === 1
        ? { access_token: "sandbox-access-token", expires_in: "3600" }
        : { ResponseCode: "0", CheckoutRequestID: "ws_CO_test-123456" },
    };
  };

  try {
    await withEnvironment(
      { ...sandboxSettings, PROPERTY_STK_ENABLED: "true" },
      async () => {
        const response = createResponse();
        await handler(
          createRequest({ phone: "0712345678", amount: 1 }),
          response
        );
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.testMode, true);
        assert.ok(response.body.orderToken);
        const stkRequest = JSON.parse(requests[1].options.body);
        assert.equal(stkRequest.Amount, 10000);
        assert.equal(stkRequest.BusinessShortCode, "174379");
        assert.equal(stkRequest.PartyA, "254712345678");
      }
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("rejects invalid test phone numbers without contacting Safaricom", async () => {
  await withEnvironment(
    { ...sandboxSettings, PROPERTY_STK_ENABLED: "true" },
    async () => {
      const response = createResponse();
      await handler(createRequest({ phone: "07123" }), response);
      assert.equal(response.statusCode, 400);
      assert.match(response.body.error, /valid Kenyan M-Pesa number/);
    }
  );
});
