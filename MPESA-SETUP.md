# Huruma Kwa Wote donation checkout

The donation site requests a Kenyan M-Pesa STK Push from the server. Donors
choose a whole-shilling amount from KSh 10 to KSh 250,000. Safaricom credentials
and the passkey stay in server-side environment variables; never put them in
browser JavaScript, HTML, browser storage, or a committed `.env` file.

## Sandbox testing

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

4. Redeploy after setting or changing environment variables. To test the
   donation form, set `DONATIONS_ENABLED=true` while `MPESA_ENV=sandbox`, then
   use a Safaricom sandbox test phone number. Sandbox transactions do not charge
   real money. Set `DONATIONS_ENABLED=false` again after testing.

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
