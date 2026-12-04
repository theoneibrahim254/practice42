# Huruma Kwa Wote payment information

The public page gives manual M-Pesa Send Money instructions for the personal
account shown on the page and has an optional automated STK form. Manual
transfers are not processed or verified by this site. Automated STK checkout
requires an authorized Safaricom merchant account; a personal Send Money phone
number is not a PayBill or Till and cannot be used as the merchant shortcode.
Keep `DONATIONS_ENABLED=false` until the merchant account and campaign details
are verified.

## Optional merchant STK sandbox setup

1. Deploy this project to Vercel. The build publishes the charity donation page
   and its assets into `dist`; set Vercel's project root directory to the
   repository root. The same build is used for the GitHub Pages preview.
2. Create and configure a Safaricom Daraja sandbox app for M-Pesa Express.
3. In the Vercel project's environment variables, set:

   | Variable | Value |
   | --- | --- |
   | `MPESA_ENV` | `sandbox` |
   | `MPESA_BUSINESS_SHORTCODE` | `174379` |
   | `MPESA_TRANSACTION_TYPE` | `CustomerPayBillOnline` |
   | `MPESA_CONSUMER_KEY` | Your Daraja sandbox consumer key |
   | `MPESA_CONSUMER_SECRET` | Your Daraja sandbox consumer secret |
   | `MPESA_PASSKEY` | The Daraja sandbox Lipa Na M-Pesa passkey |
   | `MPESA_CHECKOUT_TOKEN_SECRET` | A randomly generated secret with at least 32 characters |
   | `SITE_URL` | Your deployed HTTPS origin, for example `https://your-store.vercel.app` |
   | `MPESA_CALLBACK_URL` | `https://your-store.vercel.app/api/mpesa/callback` |
   | `DONATIONS_ENABLED` | `false` until charity and payment details have been verified |

4. Redeploy after setting or changing environment variables. To test the prompt,
   set `DONATIONS_ENABLED=true` while `MPESA_ENV=sandbox` and use a Safaricom
   sandbox test phone. Sandbox transactions do not charge real money. Set
   `DONATIONS_ENABLED=false` again after testing. This does not enable payments
   to the personal Send Money account shown on the page.

## Property-page sandbox prompt

The property page contains a separate KSh 10,000 sandbox test prompt. It does
not reserve a property and is hard-limited to Safaricom's sandbox; it cannot
collect real money. To use it on Vercel, configure the sandbox Daraja variables
above, set `PROPERTY_STK_ENABLED=true`, and redeploy. Use a Safaricom sandbox
test phone. Keep `MPESA_ENV=sandbox` and shortcode `174379`; the handler rejects
production mode. GitHub Pages is static and cannot run this API.

The contact number on the property page is not an STK settlement destination.
The supplied `174379` shortcode is for testing only. Real property payments
require an authorized production PayBill or Till, production Daraja credentials,
verified property details, and a documented deposit/refund policy. Do not enable
production checkout against the illustrative listings.

Generate a signing secret locally with Node.js:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

## Before accepting real donations

The supplied shortcode `174379` is a Safaricom sandbox/test shortcode, not a
live charity receiving account. Before opening live donations:

- Publish the charity's verified registration and contact details, beneficiary
  information, and a clear explanation of how donated funds will be used.
- Confirm directly with Safaricom that the live merchant account and settlement
  details belong to the intended charity.
- Set `MPESA_ENV=production`, the confirmed live `MPESA_BUSINESS_SHORTCODE`,
  matching `MPESA_TRANSACTION_TYPE`, and production Daraja credentials/passkey.
- Put a donation-record and reconciliation process in place. This website does
  not currently store a donation ledger or issue tax receipts.
- Only then set `DONATIONS_ENABLED=true` and redeploy. Keep it `false` until
  every item above is complete.

Set up Vercel's request-rate limiting or firewall rules for `/api/mpesa/stkpush`
before production. The API also applies a short-lived per-phone limit, but
serverless instance memory is not a shared rate-limit store. Payment success
is checked against Safaricom's STK Query API, not trusted from the unsigned
callback.

Run the payment validation tests and static storefront build with:

```text
npm test
npm run build
```
