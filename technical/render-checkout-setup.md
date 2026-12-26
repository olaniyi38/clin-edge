# Render setup for ACC TEST checkout

The user confirmed ₦7,500 NGN and chose a Render Node Web Service with Supabase Postgres for controlled TEST staging. Use a fresh Supabase project and leave existing local TEST orders in the local database. Live keys are rejected and book delivery is unavailable. Restrict the purchase flow to testers and use example buyer details.

## Resources and service settings

1. Use the dedicated `edge-academy-checkout-test` Supabase project in Frankfurt with Data API disabled. Create one Node Web Service in Render's Frankfurt region and connect it to the reviewed staging branch. The database runs on Supabase. Review the selected service plan before provisioning.
2. Use Node 22.20.0. Build command: `corepack pnpm install --frozen-lockfile && corepack pnpm run build`. Start command: `corepack pnpm run checkout:start`. Health check: `/api/checkout/health`. Disable automatic deployment for this controlled staging setup.
3. This one service serves `dist/`, deep links and `/api/checkout/*` from the same origin. It listens on Render's `PORT` at `0.0.0.0`. Do not deploy the synthetic `server/index.mjs` harness, Vite development server or a separate static site for this setup.
4. Start with `CHECKOUT_ENABLED=false`, check the site and health route, then configure the following privately in Render and enable only TEST checkout.

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `22.20.0` |
| `CHECKOUT_ENABLED` | `true` for the authorised TEST staging session; otherwise `false` |
| `CHECKOUT_INTAKE_PAUSED` | Optional. Set to `true` with checkout enabled to stop order creation and opening hosted payment while preserving verification and webhook processing. |
| `PUBLIC_APP_URL` | The exact HTTPS service origin, without a trailing slash |
| `CHECKOUT_STAGING_PASSWORD` | A separate generated password of at least 32 characters, supplied before the first deployment. Testers sign in as `checkout`. |
| `DATABASE_URL` | Supabase Connect → Session pooler URI on port `5432`, with the database password substituted and `sslmode=verify-full` appended. Encode reserved characters in the password for use in a URI. |
| `NODE_EXTRA_CA_CERTS` | `./server/checkout/supabase-postgres-ca.crt`, the official public Supabase root certificate included on the staging branch. |
| `PAYSTACK_TEST_SECRET_KEY` | The authorised TEST secret, entered securely; never use a `VITE_` variable |
| `PAYSTACK_WEBHOOK_SECRET` | Active `whsec_` signing secret, if timestamped webhook signing is enabled; otherwise leave unset |

The key stored on this workstation is ignored and private. It is not copied to Render automatically. Do not put credentials in this document, build commands or Git. No Paystack public key is needed for this hosted redirect flow.

Render startup requires the tester password. Testers can enter it at `/staging-sign-in` if the browser does not open the HTTP Basic prompt. The staging form redirects to `/checkout` after sign-in. The health check is accessible without sign-in and the public webhook requires a valid Paystack signature. The browser keeps the tester session through the hosted payment return. If using a free Render service, warm it by opening the site immediately before starting the payment.

## Database verification

The Frankfurt staging project was provisioned on the Free plan with the Data API disabled. The SQL Editor applied checkout migration version 1 and returned zero orders, zero audit entries and zero jobs before the first payment. The migration applied schema only.

The Node service applies `server/checkout/schema.sql` and records migration version 1 under a transaction and advisory lock. If applying the schema in the Supabase SQL Editor ahead of deployment, use the same schema file and create the migration record in the same transaction. Verify the orders, audit and jobs tables are present and empty before the first hosted payment. Keep the local checkout environment pointed at its local database.

After enabling checkout, require HTTP 200 from `/api/checkout/health`. The enabled health handler queries Postgres, so a response with `ok: true` and `enabled: true` verifies the Render service can reach Supabase. Keep both the test account credentials and Supabase connection URI in Render's server environment.

The first Render deployment built commit `009d490` from `codex/acc-checkout-staging` with Node 22.20.0 and pnpm 11.15.1. The [staging health endpoint](https://edge-academy-checkout-test.onrender.com/api/checkout/health) returned `ok: true` and `enabled: false` on that initial deployment.

A read-only Render build probe initially stopped at TLS certificate validation. Staging commit `13abc1e` includes the official Supabase root CA. After setting `NODE_EXTRA_CA_CERTS` and replacing the database password, Render's health endpoint returned `ok: true` and `enabled: true`, which confirms its database check passed with the live TEST process. The standard build command was restored.

The Paystack TEST webhook is registered at `https://edge-academy-checkout-test.onrender.com/api/checkout/webhook`. On 26 December 2026 at 18:47:42 UTC, Paystack recorded the first ₦7,500 TEST payment as successful for `ACC-TEST-97852f91-b483-40ba-9a85-3ceee4be047d`. Supabase shows one hosted order in state `VERIFIED`, one completed verification job with one attempt, and a `verification.verified` audit entry by `webhook-worker`. The old local TEST orders were left in local Postgres.

The same reference was reused throughout. The first initialization rejected the `.invalid` email, so the existing staging order was corrected to `acc-test@example.com`. Initial browser attempts left the transaction abandoned. The user completed the payment on the existing checkout. This verifies the hosted payment and webhook milestone only. TEST entitlement mapping and the remaining D-01–D-12 acceptance work are still open.

Render deploy `dep-dco14ui9lscs73cc79k0` is live at revision `d803ceb`. The health endpoint returned `enabled: true`, `acceptingOrders: true` and `deliveryReady: false`. Unauthenticated page/config requests returned HTTP 401 with `no-store` and `noindex`. A read-only Supabase query returned schema version 2, one hosted `VERIFIED` order with its original `COMPLETE` job, and zero entitlement and copy mappings. The first hosted payment remains a v1 payment-only record.

## Paystack and acceptance

Set the **TEST webhook** to `https://YOUR-SERVICE/api/checkout/webhook`. The server sends `https://YOUR-SERVICE/checkout` as the callback URL when initializing a payment. Configure the active webhook signing mode consistently: with a signing secret, timestamped signatures are required and legacy signatures are refused; without one, the legacy raw-body HMAC uses the TEST secret. A new-format header never falls back to legacy validation.

Verify the config advertises TEST mode and 750000 kobo/NGN. Complete an actual hosted TEST payment, then check its server-verified status. Test pending, failure, provider outage, repeated callbacks/webhooks and restart recovery. Reconcile PostgreSQL orders, verification audit and jobs with Paystack TEST records. Record redacted evidence against D-01–D-12; a successful initialization alone is not payment or delivery acceptance.

On `d803ceb`, the hosted webhook rejected a fabricated payload with an invalid signature (HTTP 401). The exact revision passed lint, production build and the two boundary scans; the local build scan found no secrets or protected documents in `public/` or `dist/`. The disposable checkout suite passed 18 tests, the synthetic harness passed 42, and the Chromium suite passed 16. Hosted rejection and local scans provide partial D-07 and D-10/D-11 evidence. Complete the linked database and hosted log/storage evidence before submitting the acceptance matrix.

Database migrations run under a transaction/advisory lock on startup. Migration v2 adds TEST entitlement and copy mappings and worker lease IDs. Earlier verified orders and their audit records are retained without creating historical mappings. For D-01, start a new TEST order on v2 and verify one `VERIFIED` order, `L1-TEST` entitlement and `TEST-ACC-C-*` copy mapping. Confirm the `GENERATED` status, protection profile and zero regenerations, then verify the same mapping after an authenticated event replay. Neither the migration nor TEST checkout serves book content.

### Reconcile one staging reference

Run the following read-only query in the restricted staging Supabase SQL Editor. Replace `ACC-TEST-REPLACE-ME` with the exact reference from Paystack TEST. The output excludes buyer details, authentication material and the hosted checkout URL.

```sql
SELECT
  o.reference, o.status AS order_status, o.amount, o.currency,
  o.gateway_status, o.transaction_id, o.verified_at,
  j.state AS job_state, j.attempts,
  e.id AS test_entitlement_id, e.licence_class,
  c.copy_id, c.protection_version, c.fulfilment_status,
  c.regeneration_count, c.created_at AS copy_created_at,
  (
    SELECT string_agg(a.action || ' by ' || a.actor, ' → ' ORDER BY a.id)
    FROM public.acc_checkout_audit a
    WHERE a.reference = o.reference
  ) AS audit_sequence
FROM public.acc_checkout_orders o
LEFT JOIN public.acc_checkout_jobs j ON j.reference = o.reference
LEFT JOIN public.acc_checkout_test_entitlements e ON e.reference = o.reference
LEFT JOIN public.acc_checkout_test_copies c ON c.entitlement_id = e.id
WHERE o.reference = 'ACC-TEST-REPLACE-ME';
```

For the first v2 success, compare `transaction_id`, reference, `750000` in minor units, `NGN` and provider status against the Paystack TEST record. Let the webhook settle before initiating any browser status check if the run is intended to prove `webhook-worker` ownership. Expect a completed job and the verification, entitlement and copy events in order. Save the redacted entitlement ID, copy ID and creation timestamp in the restricted evidence record. Re-run after an authorised replay and compare those fields. For a decline or abandonment, confirm the absence of an entitlement and copy. A v1 reference shows the historical verified payment with empty v2 mapping fields.

Use the intake pause for a checkout incident if verification can safely continue. Confirm `enabled: true` and `acceptingOrders: false` in health, and restore `acceptingOrders: true` when ready to resume. Previously issued Paystack links can still receive TEST payments. Full checkout disablement also stops the verification worker, and re-enabling checkout resumes persisted jobs. Before later schema changes, rehearse backup/restore and compatible rollback.

## Remaining engineering before real purchases

- Kotobee protected delivery, entitlement identity/recovery, revocation/refunds and source acceptance are still outstanding.
- The Kotobee account dashboard showed an active license. The separate ebook admin portal opened blank in both browsers, so Cloud Ebook access and private-reader settings could not be verified. Kotobee Author for Ubuntu can inspect whether the account has an active Cloud Ebook plan and a private staging resource. Browser testing needs a Cloud-enabled Web App or Hosted Ebook paired with Cloud Ebook controls. Use the approved private staging sample to verify named access, device limits, print/export/copy controls and revocation. Verify separately that two generated buyer copies keep the approved Pattern B placement and are visible only to their assigned reader. [Ubuntu Author](https://support.kotobee.com/en/support/solutions/articles/8000096263-download-and-install-kotobee-author-for-ubuntu) · [Kotobee cloud roles](https://support.kotobee.com/en/support/solutions/articles/8000016849-introduction-to-kotobee-cloud) · [Book-specific permissions](https://support.kotobee.com/en/support/solutions/articles/8000075656-give-a-user-access-to-selected-books-or-categories)
- Add operational visibility, reconciliation and an authorised way to inspect/retry failed jobs. Current jobs retry up to eight times with backoff; later buyer verification or an authenticated webhook can requeue an exhausted job.
- Harden rate limiting for Render's proxy and multiple instances. Current in-memory socket-IP limit is conservative and can group testers behind the same proxy. Do not blindly trust forwarded headers.
- Recovery currently relies on the same browser tab's session storage. There is no email-based order recovery or cross-device identity. A provider-accepted initialization whose response is lost may need operator reconciliation of the existing reference; do not create another charge automatically.
- Confirm final privacy/retention, terms, campaign/tax decisions, monitoring, backups and launch approval. This service stores example buyer names/emails in the database; no real buyer data is authorised for this staging milestone.

Reference: [Render Node services](https://render.com/docs/deploy-node-express-app), [Render regions](https://render.com/docs/regions), [Supabase Postgres connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase TLS verification and CA certificate](https://supabase.com/docs/guides/platform/ssl-enforcement), [Paystack webhooks](https://paystack.com/docs/payments/webhooks/).
