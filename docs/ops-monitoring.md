# Ops monitoring: uptime, app errors, security

For the operator. Nothing of this is shown in Shiftella; the owner's dashboard (anwar-os) reads it through `usage-export`.

Migration: `20261224020000_ops_monitoring.sql`. Smoke test: `supabase/tests/ops_monitoring_smoke.sql` (run inside `BEGIN … ROLLBACK`).

## Uptime

`pg_cron` job `site-monitor` (every 5 minutes) → `site_monitor_tick()` → edge function `site-monitor`. It runs on Supabase, not on the web server it watches.

| Project | Watches |
| --- | --- |
| production | `website` (shiftella.app serves the app and its script loads), `backend` (edge functions + database) |
| preprod | `dev website` (401 = up, basic auth), and production's `backend`, because a dead backend can't report itself |

A target is down after 3 failed tries 10 s apart. One Telegram message goes out when it goes down and one when it is back, to the platform Superadmin's linked Telegram; an unsent message is retried on the next round.

`GET /functions/v1/site-monitor` is a public health check: `{"ok":true}`, or 503.

Needs the Vault secrets `project_url` and `service_role_key` (already set for billing-emails) and `TELEGRAM_BOT_TOKEN`.

## App errors

The app counts crashes (`render`), uncaught errors (`uncaught`, `rejection`) and errors where the user only saw "Action failed" (`action`) with `log_client_error()`. Code: `src/shared/errors/`.

- No user, organization, device id or IP address. E-mails, ids, tokens and numbers of 5+ digits are removed. A name inside an error text can't be recognised, so don't put names into error messages.
- The same error across builds shares a fingerprint. Each error is sent once per page load, ten at most; the database takes 2,000 different rows a day.
- Not sent: lost connections, cancelled requests, browser extensions, the demo, dev, automation.

Anyone can call `log_client_error()`, so treat the texts as untrusted when showing them.

## Security self-check

`ops_security_check()` lists what a signed-out caller can reach beyond [db-security.md](db-security.md), tables without RLS, SECURITY DEFINER functions without `search_path`, views that bypass RLS and public buckets. Empty lists = fine. It runs on every read.

## Reading it

```
GET /functions/v1/usage-export?view=health&days=30     (days 1–90)
Authorization: Bearer <USAGE_EXPORT_TOKEN>
```

Returns `ops_health()`: `uptime` (targets with daily counts, incidents), `errors` (per day, groups), `jobs` (pg_cron, last run, failures in 24 h), `security`.

Everything is kept 90 days; pg_cron's own run history 30 days (`ops-cleanup`, nightly).
