# Free beta

Shiftella is free while the owner has no business registration (IČO). One switch in the database controls it: `app_settings.free_beta` (migration `20261124190000_free_beta.sql`).

## While it is on
- Every organization gets **Business**: all features, no member or location limits. `org_plan()` returns `business`, so every server gate opens.
- Nothing can be bought:
  - `billing-checkout` and plan switches in `billing-change-plan` answer `409 FREE_BETA`;
  - cancelling or resuming an existing Stripe subscription still works.
- The app reads the switch through `billing_free_beta()`:
  - the Billing page shows "Free beta" and hides the plan cards;
  - the nav pill says "Beta";
  - no trial banner and no "plan ended" dialog;
  - the landing pricing shows a "free during the beta" banner and keeps the prices as a preview.
- Subscription rows are not touched. Trials of new organizations keep counting down in the background, but nobody sees them.

## IČO day — before ending the beta
Live Stripe is already set up (account active, payouts to the owner's bank, live prices and webhook on prod). On the day the živnost is registered:

1. **Seller details — one place.** Fill `BUSINESS` in `supabase/functions/_shared/business.ts`: the name exactly as in the trade register, the místo podnikání, the 8-digit IČO. The Privacy Policy, Terms, DPA, account-deletion page, landing footer and the billing emails all read it. The repo is public and § 435 OZ makes these details public on the site anyway; if the místo podnikání is a home address, consider a virtual office (virtuální sídlo) first.
2. **Ship it.** Release the web app as usual, then redeploy the edge functions that render emails: `billing-emails` and `stripe-webhook` (they bundle `_shared/business.ts`).
3. **Stripe dashboard** (the owner does this; it asks for personal data):
   - Settings → Business → Account details / Update business details: add the IČO; keep the bank account.
   - Settings → Business → Public details: public business name, support email `support@shiftella.app`, support address, statement descriptor `SHIFTELLA`.
   - Settings → Billing → Invoices: default footer with name, address, IČO and "Neplátce DPH" (the owner is not a VAT payer).
4. **Check the pages:** `/terms`, `/privacy`, `/dpa` and the landing footer show the seller line in every language.
5. Then end the beta (below), and make one real purchase with the owner's own card to see checkout, the webhook, the invoice and, 7 days later, the payout.

## Ending the beta
Once the IČO, invoices and live Stripe are ready:

1. Tell the customers in advance: an in-app announcement plus email.
2. Give every organization created during the beta a fresh trial, so nobody drops to Free on day one (SQL editor, both projects):
   ```sql
   UPDATE public.subscriptions
      SET trial_ends_at = now() + interval '30 days'
    WHERE source = 'trial' AND status = 'trialing' AND stripe_subscription_id IS NULL;
   ```
3. Turn the switch off:
   ```sql
   UPDATE public.app_settings SET free_beta = false, updated_at = now();
   ```
4. In `index.html`, change the static `description`, `og:description` and `twitter:description` from "Během bety zdarma, bez karty" back to "30 dní zdarma, bez karty" (crawlers and link previews read the static HTML; the landing page itself switches on its own), then deploy.
5. Turn it back on the same way if needed. The app picks up the change within about 10 minutes, or on reload.
