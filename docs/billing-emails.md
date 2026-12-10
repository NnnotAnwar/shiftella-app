# Billing emails

Shiftella emails the people who manage billing for an organization about its trial and failed payments. These are service emails about the account, so there is no unsubscribe link and no preferences screen.

Nothing is sent until the owner does the setup below. Until then everything else keeps working: the functions log "not sending" and return ok.

## What is sent when

| Kind | When | Sent by |
|---|---|---|
| `trial_day1` | As soon as the no-card Business trial runs (within the hour after sign-up). Says what Business includes and when the trial ends. | hourly cron → `billing-emails` |
| `trial_day20` | 10 days before the trial ends (trial day 20 of 30). | hourly cron → `billing-emails` |
| `trial_day27` | 3 days before the trial ends (trial day 27 of 30). | hourly cron → `billing-emails` |
| `trial_ended` | Once `trial_ends_at` has passed and the org is still on the no-card trial, so it is on Free now. | hourly cron → `billing-emails` |
| `payment_failed` | Stripe sends `invoice.payment_failed`. Includes the amount when Stripe gives one, and links to the Billing page, where *Manage billing* opens the Stripe portal to update the card. | `stripe-webhook` |

Every email links to `APP_URL/billing`. No prices are quoted; the Billing page shows them.

**Recipients.** The org's Head Admins (rank 40 and up, the same rule as `canManageBilling()` in `src/features/billing/useBilling.ts`) who have signed in at least once. Pending invites, demo people (`demo_batch`, `.invalid` addresses), banned and deleted accounts get nothing. The platform Superadmin is not a customer and gets nothing either. If a payment fails and the org has no such person, the email goes to the Stripe customer's email instead.

**Language.** Each recipient gets their app language (`notification_preferences.language`): Czech, English, Slovak or Ukrainian. With no stored language, Czech.

**Who gets no trial emails:**
- grandfathered orgs;
- orgs with an active Superadmin gift;
- orgs with a Stripe subscription, including one bought during the trial;
- trials that ended more than 3 days ago, so turning this on never mails old organizations.

**Free beta.** While `app_settings.free_beta` is on, no trial email is sent and nothing is logged. The cron tick doesn't even call the function. `payment_failed` is still sent, because only a real paying subscription can fail a payment. When the beta ends and [free-beta.md](free-beta.md) step 2 gives every trial org a fresh 30 days, each of them gets `trial_day1` within the hour.

## At most once

`billing_email_log` has one row per `(organization_id, kind, key)`, unique:
- trial emails use the trial's end date as the key (`YYYY-MM-DD`, UTC), so a trial that is moved to a new end date starts over;
- `payment_failed` uses the Stripe invoice id as the key. Stripe sends the event on every retry, but the email goes out once per invoice.

A row is claimed (`sending`) before anything is sent and becomes `sent` afterwards. If every send fails, the claim is removed and the next run tries again: the next hour for trials, Stripe's next retry for a payment. Resend's `Idempotency-Key` covers a send that went out but whose answer was lost.

**Catch-up.** If the cron missed stages (the function was down, the secrets were set late), only the latest due stage is sent. The earlier ones are logged as `skipped` and never sent. An org created 3 days ago gets `trial_day1` once. One that reaches day 25 with nothing sent gets only the 10-days-left email.

The table has RLS on and no policies. Only the service role reads or writes it.

```sql
-- what was sent recently
SELECT l.created_at, o.name, l.kind, l.key, l.status, l.recipients, l.detail
  FROM public.billing_email_log l JOIN public.organizations o ON o.id = l.organization_id
 ORDER BY l.created_at DESC LIMIT 50;
```

## Setup (owner, per project: preprod first, then prod)

### 1. Sending domain in Resend
The sender must be on a domain verified in Resend. Today only **anwarnnnot.com** is verified, so **shiftella.app** has to be added first. Add its DNS records in Cloudflare and verify it, as described in [email-domain.md](email-domain.md) steps 1–3. Until shiftella.app is verified, Resend rejects every send from `billing@shiftella.app`. The function logs the error and retries the next hour.

Then create a Resend API key: Resend → **API Keys → Create**, permission **Sending access**, domain **shiftella.app**. Use a separate key per project if you like.

### 2. Function secrets
```sh
supabase secrets set --project-ref <project-ref> \
  RESEND_API_KEY=re_... \
  EMAIL_FROM='Shiftella <billing@shiftella.app>'
```
`APP_URL` is already set for billing ([billing.md](billing.md) step 5). On preprod it is the preprod URL. Never commit any of these values. To stop sending, unset either one: `supabase secrets unset --project-ref <project-ref> RESEND_API_KEY`.

### 3. Database
Apply the migration **`20261210120000_billing_emails.sql`**, in order after the earlier ones:
```sh
supabase db query --remote -f supabase/migrations/20261210120000_billing_emails.sql   # or supabase db push
```
It creates `billing_email_log`, the internal functions `billing_email_recipients()`, `billing_trial_email_candidates()` and `billing_emails_tick()` (service role only), and the hourly pg_cron job `billing-emails` (minute 17). It also turns on `pg_net` if it isn't on yet.

### 4. Vault secrets for the cron call
The cron job calls the function through `pg_net` and reads the URL and key from Vault. Create them once per project (SQL editor):
```sql
SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
SELECT vault.create_secret('<the project''s service-role / secret key>', 'service_role_key');
```
If they already exist, change them with `vault.update_secret(id, new_value)`. Until both are set, the tick logs a line and does nothing.

### 5. Functions
```sh
supabase functions deploy billing-emails --project-ref <project-ref> --no-verify-jwt
supabase functions deploy stripe-webhook --project-ref <project-ref> --no-verify-jwt
```
`billing-emails` runs without JWT verification because cron calls it server to server. It checks for a service-role bearer itself (`_shared/callerAuth.ts`) and answers anyone else with 401. `stripe-webhook` changed (it sends `payment_failed`), so redeploy it.

### 6. Check
```sh
psql "$PREPROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/billing_emails_smoke.sql
```
It runs in a transaction that is rolled back and ends with `BILLING EMAILS SMOKE OK`.

To send now instead of waiting for minute 17, turn the beta off on preprod first if it is on, then run:
```sql
SELECT public.billing_emails_tick();          -- returns the pg_net request id, or NULL when it did nothing
SELECT * FROM net._http_response ORDER BY created DESC LIMIT 5;   -- the function's answer
```
The function's answer is JSON like `{ "ok": true, "candidates": 3, "sent": 1, "failed": 0 }`, or `"skipped": "free_beta" | "not_configured"`.

For `payment_failed` on preprod (Stripe test mode): use the card `4000 0000 0000 0341`, then `stripe trigger invoice.payment_failed`, or advance a test clock past the renewal.

## Code

| What | Where |
|---|---|
| Stages, catch-up, copy (cs/en/sk/uk), HTML + text | `supabase/functions/_shared/billingEmails.ts` (pure) |
| Recipients, log, Resend, trial run, payment failed | `supabase/functions/_shared/billingEmailSend.ts` |
| Cron entry point | `supabase/functions/billing-emails/index.ts` |
| Payment failed hook | `supabase/functions/stripe-webhook/index.ts` (`invoice.payment_failed`) |
| Tests | `_shared/billingEmails_test.ts`, `_shared/billingEmailSend_test.ts` (Deno), `supabase/tests/billing_emails_smoke.sql` |

Run the Deno tests from a copy outside the repo (the root `package.json` confuses Deno's npm resolution):
```sh
cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test --allow-env --allow-net=esm.sh _shared/billingEmails_test.ts _shared/billingEmailSend_test.ts
```

Free's limits in the copy (5 people, 1 location) mirror `LIMITS.free` in `src/features/billing/plans.ts`. Change them together.
