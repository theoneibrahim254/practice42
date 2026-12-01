# KitchenPro payments

The KitchenPro site is in `practice42/`. Its checkout offers Pesapal online payments alongside the existing manual M-Pesa deposit instructions. The Pesapal API runs only on Vercel; GitHub Pages continues to publish a static site and cannot securely call Pesapal.

## Deploy the KitchenPro app on Vercel

1. Import this repository into Vercel and set **Root Directory** to `practice42`.
2. Deploy once to get the public site URL. In Vercel Project Settings, add the Pesapal environment variables below for the same deployment environment.
3. Use Pesapal sandbox credentials and `PESAPAL_ENV=sandbox` for testing. Switch to `PESAPAL_ENV=live` and live credentials only after Pesapal enables the merchant account.
4. Set `SITE_URL` to the exact HTTPS origin, for example `https://your-site.vercel.app`, then redeploy.
5. Add a temporary `PESAPAL_SETUP_TOKEN` (at least 32 random characters) and redeploy. Register the IPN using the command below, set the returned notification ID as `PESAPAL_NOTIFICATION_ID`, then remove `PESAPAL_SETUP_TOKEN` and redeploy again.
6. Never place Pesapal keys or setup tokens in HTML, Git, browser code, or chat. Add secrets only in Vercel's private Environment Variables settings.

Required Vercel variables:

| Variable | Value |
| --- | --- |
| `SITE_URL` | Exact public HTTPS origin with no path |
| `PESAPAL_ENV` | `sandbox` or `live` |
| `PESAPAL_CONSUMER_KEY` | Consumer key from the matching Pesapal environment |
| `PESAPAL_CONSUMER_SECRET` | Consumer secret from the matching Pesapal environment |
| `PESAPAL_NOTIFICATION_ID` | IPN ID returned by the one-time registration request |
| `PESAPAL_SETUP_TOKEN` | Temporary random token used only to register the IPN |

After setting the temporary token, register the notification URL from PowerShell (replace the values locally; do not share them):

```powershell
$headers = @{ Authorization = "Bearer $env:PESAPAL_SETUP_TOKEN" }
Invoke-RestMethod -Method Post -Uri "https://your-site.vercel.app/api/pesapal/register-ipn" -Headers $headers
```

Save the returned `notificationId` in Vercel as `PESAPAL_NOTIFICATION_ID`. The registered callback is `https://your-site.vercel.app/api/pesapal/ipn`.

## Payment behavior and limits

Product names and prices are checked server-side; the browser cannot set the amount. Pesapal credentials are used only by the Vercel functions. On return from Pesapal, the site asks Pesapal's status API to verify the merchant reference, currency, amount, and transaction status before displaying a completed payment.

This integration does not persist orders or payment records. A successful browser return is not a substitute for an order database or server-side fulfilment workflow; do not automatically fulfil orders based only on the browser page. Add persistent order storage, reconciliation, and request rate limiting before production use. Keep the GitHub Pages workflow for static publishing only; its M-Pesa instructions are not an automated payment integration.