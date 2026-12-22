# Billing (Stripe) — setup guide

Shiftella bills **per organization**. One row in `public.subscriptions` per org
holds its plan; Stripe is the source of truth for paid plans and a webhook
mirrors it into the database. Nothing here is live until you do the steps below.

> **Free beta is on.** Until the owner has a business registration (IČO), every
> organization gets Business for free and nothing can be bought. The switch, and
> how to end it, are in [free-beta.md](free-beta.md).

> **Billing emails** (trial day 1, 10 and 3 days left, trial ended, payment
> failed) go to each org's billing managers through Resend. What is sent when,
> and the setup (Resend key, sender domain, Vault secrets, cron), are in
> [billing-emails.md](billing-emails.md).

## Plans

| Plan | Price (excl. VAT) | Limits | Adds |
|---|---|---|---|
| **Free** | 0 Kč | 5 members · 1 active location | Core: clock in/out, rota, requests, announcements, availability, **push notifications**, **hours overview** (Timesheets, read-only) |
| **Team** | **449 Kč / €17.90 per month for up to 15 members**, then **+35 Kč / €1.40 per member** · yearly **359 Kč / €14.30 per month + 28 Kč / €1.10 per extra member** (billed 4 308 Kč + 336 Kč per extra member a year) | **no member cap · 3 active locations** | Exports & payroll data (PDF/XLSX/CSV, Podklady pro mzdy, Money S3), timesheet corrections, kiosk + venue Wi-Fi clock-in (`attendanceControl`), shift swaps & open shifts, templates / copy month, wages, custom roles, Telegram bot, rest-rule & labour-law warnings |
| **Business** — for chains | **45 Kč / €1.80 per member / month** · yearly **36 Kč / €1.45** (billed 432 Kč / €17.40 per member a year) · **minimum 10 members billed** | Unlimited (needed from the 4th location) | Everything in Team + analytics across locations, activity log, coverage requirements, **reply within 1 working day** (`prioritySupport`), **30-min online setup call** (`onboardingHelp`) |

**2026-12-15 catalog change** (`20261215180000_pricing_team_overage.sql`; billing
is not live yet, so no paying customer moves): Team lost its 15-member cap —
there is no price jump at the 16th member, each one above 15 adds 35 Kč
(yearly 28 Kč a month); rest rules / labour-law warnings moved Business → Team;
push notifications and the read-only Timesheets page moved to Free (exports,
wages and corrections stay Team; the kiosk and the venue Wi-Fi check stay Team
through the new `attendanceControl` key); `earlyAccess` was replaced by
`onboardingHelp`; `prioritySupport` became a real promise (see *Priority
support* below).

- **Trial:** every new organization gets **30 days of Business**, no card.
  Afterwards it falls back to Free: nothing is deleted; whatever is above the
  Free limits stays but becomes read-only (no new members / locations, gated
  pages show an upgrade prompt).
- **Switch to Free** (Billing page, Free card) cancels a live subscription
  **at the end of the paid period** (or of the Stripe trial) — nothing is
  refunded or charged; until then the plan keeps working, and it can be
  resumed. When a paid subscription has ended, the org is on Free with the
  same rules as after the trial (see *Plan ended prompt*).
- **Existing organizations** (at migration time) are **grandfathered**:
  Business, forever, free (`source = 'grandfathered'`).
- **Gifts:** the Superadmin can grant any org Team or Business for free, until a
  date or forever (Team → Organizations → edit an org → *Plan (free grant)*).
  An active gift wins over everything, Stripe included; the webhook never
  touches it. Choosing *Free* there removes the gift.
- **Superadmin** bypasses every gate and limit.
- Limits are enforced **in the database** (triggers on `profiles` and
  `locations`), not only in the UI. The invite function returns a clear
  `PLAN_LIMIT_MEMBERS` (402) message before even trying (Free only now — Team
  and Business have no member cap).

## 1. Stripe products and prices

Create everything in **test mode** first, then repeat in live mode.

Create two products, **Shiftella Team** and **Shiftella Business**, and four
recurring prices. Each price is in **CZK** with an **EUR currency option**
(Price → *Add more currencies*), so Checkout shows EUR to customers outside CZ.
Set **Tax behavior = Exclusive** on every price (prices are excl. VAT).

| Env var | Product | Pricing model | CZK | EUR | Interval |
|---|---|---|---|---|---|
| `STRIPE_PRICE_TEAM_TIERED_MONTH` | Team | **Graduated** (per member, see below) | 449.00 flat for 1–15, then 35.00 / member | 17.90 flat, then 1.40 / member | monthly |
| `STRIPE_PRICE_TEAM_TIERED_YEAR` | Team | **Graduated** (per member, see below) | 4 308.00 flat for 1–15, then 336.00 / member | 171.60 flat, then 13.20 / member | yearly |
| `STRIPE_PRICE_BUSINESS_MONTH` | Business | **Per unit** (per member) | 45.00 | 1.80 | monthly |
| `STRIPE_PRICE_BUSINESS_YEAR` | Business | **Per unit** (per member) | 432.00 | 17.40 | yearly |

**The Team graduated price, step by step** (Dashboard → Product catalog →
*Shiftella Team* → *Add another price*; do it once for monthly, once for
yearly; test mode first, then live):

1. *Pricing model* → **Graduated pricing** (not *Volume*).
2. Currency **CZK**. Tiers:
   - **First unit 1, last unit 15:** *Per unit* **0.00**, *Flat fee* **449.00**
     (yearly: **4 308.00**).
   - **16 and above (∞):** *Per unit* **35.00** (yearly: **336.00**), *Flat
     fee* **0.00**.
3. *Add more currencies* → **EUR**, same tiers: flat **17.90** / per unit
   **1.40** (yearly: flat **171.60** / per unit **13.20**).
4. *Billing period* Monthly (or Yearly); *Include tax in price* → **No**
   (Tax behavior = Exclusive).
5. Price metadata: `plan=team` (the webhook's fallback).
6. Product / price description (Czech customers see it on the invoice):
   *„Shiftella Team — až 15 lidí v ceně, každý další 35 Kč měsíčně"*
   (yearly: *„… každý další 28 Kč měsíčně, účtováno ročně"*).
7. Copy the two `price_…` ids into `STRIPE_PRICE_TEAM_TIERED_MONTH` /
   `STRIPE_PRICE_TEAM_TIERED_YEAR` (see *Secrets*).
8. Archive the old flat Team prices **only after** no subscription uses them
   (there are none while billing is off — then archive them right away and
   unset `STRIPE_PRICE_TEAM_MONTH` / `_YEAR`).

Optional but handy: add metadata `plan=team` / `plan=business` on each price
(the webhook falls back to it if a price id isn't in the secrets).

**Quantities:** Team with quantity **= members in the org** (min. 1) on the
graduated price — Stripe charges the flat 449 Kč for the first 15 and 35 Kč
for each further one, so there is no jump; Business with quantity **= members
in the org, minimum 10**. Both follow the team automatically (see *Seat
sync*).

**Legacy flat Team prices** (`STRIPE_PRICE_TEAM_MONTH` / `_YEAR`, quantity 1)
are still recognised: `priceFor()` prefers the tiered var and falls back to
the legacy one; `planForPrice()` maps both to Team; `isFlatTeamPrice()` keeps
quantity 1 on a subscription that still sits on a legacy price (seat sync
won't multiply a flat price).

## 2. Tax / VAT

> **VAT:** the operator is **not VAT-registered** (neplátce DPH). Prices are final; keep `STRIPE_AUTOMATIC_TAX=false` and the UI says no VAT is added. If that changes, turn on Stripe Tax, set the secret to `true` (or remove it) and bring back the "excl. VAT" wording.

Turn on **Stripe Tax** (Settings → Tax), register your Czech VAT, and set the
origin address. Checkout runs with `automatic_tax` and collects the customer's
address and VAT id (`tax_id_collection`). Until Stripe Tax is set up you can
start Checkout without it by setting the secret `STRIPE_AUTOMATIC_TAX=false`.

## 3. Customer Portal

**Nothing to set up by hand.** `billing-portal` opens the portal with its own
configuration, which `ensurePortalConfiguration()` in
`supabase/functions/_shared/billing.ts` finds (an active configuration with
`metadata.shiftella = v2`) or creates on first use, so live mode configures
itself. It allows:

- update payment method, invoice history, billing details (email, address,
  name, tax id), **cancel** at period end;
- **no plan switching** (`subscription_update` disabled). Stripe carries the
  quantity over on a portal switch, which would mis-price a switch between
  per-member and graduated prices. Plan and interval changes happen in the app instead (see
  *Plan changes* below).

The return URL is passed per session (`APP_URL/billing`). The Dashboard's
*default* portal configuration is no longer used; leave it as it is. To change
the portal's settings, bump the tag (`v2` → `v3`) in the helper so a fresh
configuration is created.

## 4. Webhook

Developers → Webhooks → **Add endpoint**:

- URL: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`
- Events:
  - `checkout.session.completed`
  - `customer.subscription.created`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
  - `invoice.payment_failed`
  - `invoice.upcoming` (safety net: re-syncs the Business quantity before renewal)
- Copy the **signing secret** (`whsec_…`) for the next step.

## 5. Secrets

```sh
supabase secrets set --project-ref <project-ref> \
  STRIPE_SECRET_KEY=sk_test_... \
  STRIPE_WEBHOOK_SECRET=whsec_... \
  STRIPE_PRICE_TEAM_TIERED_MONTH=price_... \
  STRIPE_PRICE_TEAM_TIERED_YEAR=price_... \
  STRIPE_PRICE_BUSINESS_MONTH=price_... \
  STRIPE_PRICE_BUSINESS_YEAR=price_... \
  APP_URL=https://shiftella.app
# optional, until Stripe Tax is configured:
# supabase secrets set --project-ref <project-ref> STRIPE_AUTOMATIC_TAX=false
```

`APP_URL` is where Checkout / the Portal send people back (`/billing`); use the
preprod URL on preprod. Never commit any of these values.

The old flat `STRIPE_PRICE_TEAM_MONTH` / `STRIPE_PRICE_TEAM_YEAR` are optional
now (only for subscriptions still on a flat Team price); when only they are
set, new Team checkouts keep using the flat price — set the `_TIERED_` pair to
switch. To drop them: `supabase secrets unset --project-ref <project-ref>
STRIPE_PRICE_TEAM_MONTH STRIPE_PRICE_TEAM_YEAR`.

## 6. Database + functions

```sh
# the migration: subscriptions table, org_plan(), limits, trial seed,
# grandfathering backfill, gifts (admin_set_org_plan / admin_clear_org_plan)
supabase db push --project-ref <project-ref>        # or apply 20261121120000_billing_subscriptions.sql

supabase functions deploy billing-checkout    --project-ref <project-ref>
supabase functions deploy billing-change-plan --project-ref <project-ref>
supabase functions deploy billing-portal      --project-ref <project-ref>
supabase functions deploy stripe-webhook   --project-ref <project-ref> --no-verify-jwt
# these changed too (limit check, seat sync; send-push: device push on every
# plan, the Telegram bot Team+, Business feedback marked as priority):
supabase functions deploy invite-employee delete-employee delete-account --project-ref <project-ref>
supabase functions deploy send-push --project-ref <project-ref> --no-verify-jwt
# billing emails (trial reminders, payment failed) — setup in billing-emails.md:
supabase functions deploy billing-emails --project-ref <project-ref> --no-verify-jwt
```

Check it: `psql "$PREPROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/billing_smoke.sql`
(runs in a transaction that is rolled back; ends with `BILLING SMOKE OK`).

> Order matters on prod: run the migration **before** the first new
> organization signs up, otherwise the backfill grandfathers it too (harmless,
> but it wouldn't get a trial — it would get Business forever).

## 7. Test

- Card `4242 4242 4242 4242`, any future date, any CVC. Declines:
  `4000 0000 0000 0341` (attaches, then fails on renewal → `past_due`).
- As a Head Admin on web: Billing → pick Team or Business → Checkout → back on
  `/billing?checkout=success`; the page polls until the webhook has written the
  row.
- Local webhook testing: `stripe listen --forward-to
  http://127.0.0.1:54321/functions/v1/stripe-webhook` and use the `whsec_` it
  prints as `STRIPE_WEBHOOK_SECRET` (`supabase functions serve --env-file …`).
- Trigger a renewal/seat check: `stripe trigger invoice.upcoming`.
- Plan switch: on a live Business subscription, *Switch to Team* → the
  subscription shows Team × 1 in Stripe and a credit on the next invoice;
  *Switch to Business* back → Business × max(10, members), invoiced at once.
  *Manage billing* opens a portal without any plan-switch option.
- Switch to Free: on a live subscription, Free card → *Switch to Free* →
  confirm → Stripe shows "Cancels {date}"; the Billing page shows *Ends {date}*,
  *From {date}* on the Free card and *Resume subscription*. *Resume* → the
  cancel is gone in Stripe. To see the plan-ended prompt, cancel the
  subscription immediately in the Stripe Dashboard (or with a test clock
  advance past the period end): the webhook writes `status = canceled`, the
  next app open shows *Your subscription has ended* once.

## 8. Stripe Dashboard settings before going live

Things only the Dashboard can set (do them in test mode, then again in live mode):

1. **Product descriptions in Czech.** Checkout shows the product description under
   the price. Products → *Shiftella Team* / *Shiftella Business* → edit the
   description, e.g. "Až 15 lidí a 3 pobočky, jedna cena za celý tým" and
   "Neomezeně lidí a poboček, platíte za každého člověka (min. 10)".
2. **Failed payments end the subscription.** Settings → Billing → *Subscriptions
   and emails* → *Manage failed payments*: after the last retry choose **Cancel the
   subscription**. The terms promise that the organization then moves to Free;
   "mark as unpaid" would leave it on the paid plan.
3. **Card only.** Checkout asks for `payment_method_types: ['card']` (Apple Pay /
   Google Pay come with it), so Klarna & co. stay off whatever the Dashboard's
   payment-method settings say. Nothing to do, just don't be surprised.
4. **Language.** Checkout, the Portal and invoices follow the app language
   (cs / sk; uk and en → English — Stripe has no Ukrainian): every billing call
   updates the customer's `preferred_locales`, which the invoice e-mails, PDFs and
   the hosted invoice page use.

## What the Billing page shows before a switch

An upgrade charged now (Team → Business, monthly → yearly) first calls
`billing-change-plan` with `preview: true`. Stripe's invoice preview gives the
exact amount for today, the credit for the unused part of the current period and
any account balance (e.g. a 1 Kč proration below Stripe's 15 Kč minimum is
carried over). The dialog shows it ("Dnes zaplatíte 3 871,02 Kč …"), and the
switch sends the preview's `prorationDate` back so the charge matches.

## Deleting the last account

When the last person of an organization deletes their account
(`delete-account`), its paid Stripe subscription is cancelled first — right
away, no refund, no final invoice. If Stripe can't be reached, the account is
not deleted, so an empty organization is never billed.

## How it works (for maintainers)

- **Effective plan** = `org_plan(org)` in SQL, `effectivePlan()` in
  `src/features/billing/entitlements.ts` (keep them in step): active gift →
  its plan; no-card trial past `trial_ends_at` → free; `trialing` / `active` /
  `past_due` → the plan (past_due = grace while Stripe retries); `canceled` /
  `incomplete` → free. `org_plan()` is internal (service role + SECURITY
  DEFINER functions); clients read their own plan through `org_usage()`.
- **Server-side feature gates** (`20261124120000_plan_feature_gates.sql`):
  `plan_feature_gate` triggers refuse inserts / updates of `shift_templates`,
  `shift_swaps` (incl. the swap RPCs), `open_shifts` (incl. claims),
  `member_wages` (Team+) and `coverage_requirements` (Business) with
  `PLAN_FEATURE:<feature>`; the client shows the upgrade nudge
  (`usePlanErrorHandler`, `planErrors.ts`). Reads, deletes and closing what is
  open (withdraw / decline a swap, release a claim) stay allowed, so a
  downgraded org keeps its data read-only. Superadmin and writes without a
  signed-in user pass. The SQL mapping (`plan_has_feature`) mirrors
  `PLAN_FEATURES` in `plans.ts`. Copy month stays UI-only (it inserts plain
  rota rows). Smoke test: `supabase/tests/plan_gates_smoke.sql`.
  Custom roles and the Activity log (`20261223010000_plan_gates_roles_activity.sql`):
  `org_roles` / `org_role_permissions` inserts and updates by a signed-in user
  and `move_org_role` need `customRoles` (deleting stays allowed; the org seed
  and demo data run SECURITY DEFINER and pass); the org-wide branch of the
  `shift_audit_log` read policy needs `activityLog` — a person's own
  notifications stay readable on every plan. Helper: `my_org_has_feature()`.
- **Superadmin invites** skip the member limit: `invite-employee` marks the
  pending invite `bypass_limits`, which `enforce_member_limit` honours.
- **Who can pay:** the org's Head Admin (and Superadmin) —
  `has_permission('billing', 'write')`, which only rank ≥ 40 passes today.
- **Seat sync** (Team and Business; quantity = members, Business min. 10,
  Team on a legacy flat price held at 1): `syncSeats()` in
  `supabase/functions/_shared/billing.ts` runs after `invite-employee`,
  `delete-employee` and `delete-account`, after every subscription
  created/updated event (a safety net; plan switches already set the right
  quantity) and on `invoice.upcoming`. It skips orgs without a live Stripe subscription (trial,
  grandfathered, gifts) and never fails the member action. Invited people
  count from the invite (their profile exists from then).
  Proration: monthly plans put the difference on the next invoice; **yearly plans collect seat changes once a month** (`create_prorations` + `pending_invoice_item_interval` = 1 month: one invoice for everyone added that month, net of anyone removed — not one invoice per invitation); at renewal (`invoice.upcoming`) the count is corrected without proration.

- **Plan changes** (Team ⇄ Business, monthly ⇄ yearly) for an org with a live
  Stripe subscription (`trialing` / `active` / `past_due`) happen **on the
  Billing page**, never in the portal: the other plan's card shows *Switch to
  {plan}*, the current plan's card shows *Switch to yearly / monthly* when the
  toggle differs, and one confirm shows the new price (Team: 449 Kč for 15
  people + N × 35 Kč; Business N × unit, min. 10) and whether it's charged
  now, credited, or free during the trial. The `billing-change-plan` function
  then updates the subscription item in place with the new price and the
  right quantity (Team members, Business max(10, members)), clears
  `cancel_at_period_end`, sets
  `metadata.plan`, and writes the row (`syncFromStripe`).
  - **Proration** (`prorationForChange()` in `_shared/billing.ts`, mirrored by
    `changeKind()` in `src/features/billing/plans.ts`): an **upgrade**
    (Team → Business, or monthly → yearly) uses `always_invoice`, so the
    prorated difference is charged right away; a **downgrade** uses
    `create_prorations`, a credit on the next invoice; while **trialing**,
    `none`. Stripe resets the billing cycle on any interval change and
    invoices it at once; on yearly → monthly the unused year exceeds the new
    month, and the rest is kept as a customer credit balance.
  - **Refused:** no live subscription → 409 `NO_SUBSCRIPTION` (the app falls
    back to Checkout); gifts (`GRANTED`) and grandfathered orgs
    (`GRANDFATHERED`); to Team when the org doesn't fit, 409
    `PLAN_LIMIT_LOCATIONS` (> 3 active locations; Team has no member cap). Same plan + interval → `{ ok: true, unchanged: true }`.
  - Native apps show no switch buttons (store rules, as for Checkout).
- **Switch to Free = cancel at period end.** The Free card shows *Switch to
  Free* for an org with a live Stripe subscription (`trialing` / `active` /
  `past_due`) that isn't already cancel-scheduled. One confirm says when it
  ends (`current_period_end`, which is the trial end while trialing), that
  everything works until then, and that afterwards the Free limits apply
  (5 people, 1 location) and anything above them becomes read-only — nothing
  is deleted; when the org is over those limits it lists today's counts.
  `billing-change-plan` with `{ plan: 'free' }` sets
  `cancel_at_period_end: true` (no proration, no charge), writes the row
  (`syncFromStripe`) and returns `{ ok: true, plan: 'free', endsAt }`; toast
  "Your subscription ends on {date}, then you move to Free." Same refusals as
  a switch (`GRANTED`, `GRANDFATHERED`, `NO_SUBSCRIPTION`); already scheduled
  → `{ ok: true, unchanged: true, endsAt }`. The portal's own *Cancel* does
  the same thing.
- **Resume.** While `cancel_at_period_end` is set, the status chip reads
  *Ends {date}*, the current plan shows *Ends on {date} — then you move to
  Free* with a *Resume subscription* button, and the Free card shows *From
  {date}* instead of its button. Resume calls `billing-change-plan` with
  `{ action: 'resume' }` → `cancel_at_period_end: false` (no charge, no
  confirm, toast "Subscription resumed."). Any plan / interval switch also
  clears a scheduled cancel (its confirm says so). Request parsing, refusals
  and the cancel flag are pure helpers in `_shared/billing.ts`
  (`parseChangeRequest`, `changeRefusal`, `cancelFlagTarget`, `endsAtOf`),
  tested by `_shared/billing_test.ts` (`deno test`, from a copy of
  `supabase/functions` outside the repo).
- **Plan ended prompt.** When a paid Stripe subscription has ended
  (`status = canceled`, effective plan Free, no active gift, not
  grandfathered — `planEnded` / `subscriptionEnded()` in `entitlements.ts`),
  the owner sees, on the web only and never on `/billing`, the same one-time
  dialog as after the trial (`PlanEndedDialog`, rules in `endedPrompt.ts`)
  titled *Your subscription has ended*: what Free keeps, what needs a paid
  plan, *Choose plan* → `/billing`, *Stay on Free*. It is remembered on the
  device per organization **and per ended subscription id**
  (`billing-plan-ended-seen:{org}:{sub}`), so a later subscription that ends
  asks again; opening `/billing` counts as seen. The banner says *Your
  subscription has ended — you are on Free now.* with *Choose plan*
  (dismissible for the day), the Billing page shows a *Subscription ended*
  chip, and the nav pill shows *Choose plan* as on any Free org. Native apps
  get only the banner, with "manage on the web" and no link.
- **Trial carry-over:** upgrading with more than 2 days of the trial left sets
  Stripe's `trial_end` to the trial's end, so nothing is charged before it.
- **Activity log:** `plan_changed` (plan / status / interval / cancel at period
  end), `plan_granted`, `plan_grant_removed`.
- **Push notifications** reach every plan (since 2026-12-15). The
  **Telegram bot** stays Team+: `send-push` skips Telegram for Free orgs, and
  linking needs Team (`telegram` feature; `create_telegram_link_code` checks
  `org_plan() <> 'free'`).
- **Timesheets on Free:** the page is open on every plan, read-only on Free
  (hours per person per month, the person detail, breaks deducted). Exports,
  Podklady pro mzdy and Money S3 (`exports`), wages (`wages`) and manual
  corrections (`timesheetEdits`, UI-only — edits are not gated server-side)
  stay Team; the export buttons open the Team upsell. The kiosk and the venue
  Wi-Fi check use `attendanceControl` (DB: `kiosk_*`, `location_network_*`,
  `venue_network_status`).
- **Priority support (Business).** `app_feedback.priority` is set by the
  BEFORE INSERT trigger (`_org_priority_support(org)`), never by the client:
  true only when the org has a **real Business subscription** — a Stripe
  subscription (`active`, `past_due`, or a Stripe trial of a chosen Business
  plan) or an active Business gift. Not the free beta, not the no-card trial,
  not grandfathered orgs. Priority messages skip the one-alert-per-hour
  throttle, the Superadmin's push / Telegram alert starts with
  "⚡ Business ·", and the inbox (`/feedback`) lists open priority items first
  with a "Business · do 1 prac. dne (date)" badge — the next working day in
  Prague, skipping weekends and the `public_holidays` table (turns red when
  overdue). Business users see "We reply within 1 working day." in the
  feedback dialog. Client mirror: `hasPrioritySupport()` in `entitlements.ts`.
- **Setup help (Business, `onboardingHelp`).** The Billing page of an org with
  priority support shows *Book setup help*, which opens the feedback dialog
  prefilled (question, "I'd like to book setup help (30 min online).", may
  contact). No booking integration — the reply arranges the call.

## Native apps (App Store / Google Play)

In the iOS / Android app (`Capacitor.isNativePlatform()`) the Billing page shows
**only the plan status** — no prices, no upgrade buttons, no links to an
external purchase — plus the neutral line "Manage your subscription in
Shiftella on the web." Upgrade prompts inside gated pages follow the same rule.
This keeps the apps within Apple's / Google's rules on digital purchases
outside the store (the "reader"-style approach: the account is bought on the
web). Don't add a link or a price to the native UI without checking the
current store guidelines first.
