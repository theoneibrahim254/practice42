# M-Pesa checkout setup

The storefront requests a Kenyan M-Pesa STK Push from the server. Safaricom
credentials and the passkey stay in server-side environment variables; never
put them in `shop.js`, HTML, browser storage, or a committed `.env` file.

## Sandbox testing

1. Deploy this project to Vercel. The build copies only the Everyday storefront
   pages and shared assets into `dist`, so unrelated files in the repository
   are not published as website content. Set Vercel's project root directory to
   the repository root.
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

4. Redeploy after setting or changing environment variables. Use a Safaricom
   sandbox test phone number to test the prompt; sandbox transactions do not
   charge real money.

Generate a signing secret locally with Node.js:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

## Before accepting real payments

The supplied shortcode `174379` is a Safaricom sandbox/test shortcode, not the
store's live receiving account. Safaricom STK Push charges the customer's
entered phone and settles the payment to the registered business PayBill or
Buy Goods Till. It does **not** send an STK Push payment directly to the
personal phone number `0710716571` shown as the store's M-Pesa support contact.
To accept real payments, first arrange the
correct merchant account and settlement details directly with Safaricom, then
set `MPESA_ENV=production`, the live PayBill/Till `MPESA_BUSINESS_SHORTCODE`,
the matching `MPESA_TRANSACTION_TYPE`, and production Daraja API credentials
and passkey. Do not enable production until Safaricom has confirmed that the
merchant shortcode settles to the intended account.

Set up Vercel's request-rate limiting or firewall rules for `/api/mpesa/stkpush`
before production. The API also applies a short-lived per-phone limit, but
serverless instance memory is not a shared rate-limit store. Payment success
is checked against Safaricom's STK Query API, not trusted from the unsigned
callback. Orders are not persisted by this storefront, so connect an order
database and fulfilment workflow before relying on payment confirmation to
ship goods.

Run the payment validation tests and static storefront build with:

```text
npm test
npm run build
```
