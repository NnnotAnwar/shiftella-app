# Database function grants

Every function in `public` is reachable as `/rest/v1/rpc/<name>` by any role that
holds `EXECUTE` on it. Supabase's default privileges grant `EXECUTE` to `anon`,
`authenticated` and `PUBLIC` on every new function, so **each migration that
creates a function must set its grants explicitly**.

| Kind of function | Who gets `EXECUTE` | Example |
| --- | --- | --- |
| Trigger function | nobody but `service_role` (`REVOKE ALL … FROM PUBLIC, anon, authenticated`). Postgres checks `EXECUTE` only at `CREATE TRIGGER`, never when the trigger fires. | `audit_clock()` |
| Client RPC (called with `supabase.rpc()` from `src/`) | `authenticated, service_role`. Never `anon` unless the landing page needs it. | `publish_schedule()` |
| Public on purpose | `anon, authenticated, service_role` | `billing_free_beta()`, `log_app_open()`, `log_client_error()`, the four kiosk RPCs (below) |
| Helper used inside an RLS policy, or by a `SECURITY INVOKER` function / trigger | `authenticated, service_role`. A policy runs as the querying role, so revoking it breaks every query on that table. | `get_my_org_id()`, `has_permission()` |
| Internal helper (only called from `SECURITY DEFINER` functions, cron, or Edge Functions through the service-role client) | `service_role` only | `role_rank()`, `profile_has_permission()`, `org_plan()` |

Every `SECURITY DEFINER` function also needs `SET search_path = public`.

Template:

```sql
REVOKE ALL ON FUNCTION public.my_fn(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_fn(uuid) TO authenticated, service_role;
```

Since `20261224010000_anon_least_privilege.sql` new tables and functions get no
`anon` / `PUBLIC` access by default, and signed-out callers hold no table grants
except `SELECT` on `app_updates`. Grant on purpose, and add anything new that is
public to the list in `ops_security_check()` as well as to this page.

Check before merging: run the Supabase security advisor on preprod, and on
preprod **and production** this query (issue #368), which must return `ok: true`
(it lists whatever a signed-out caller reaches beyond the lists here):

```sql
SELECT public.ops_security_check();
```

The advisor's
"Signed-In Users Can Execute SECURITY DEFINER Function" warnings that remain are
the client RPCs and RLS helpers above. They are expected. Every
"Public Can Execute" warning except `billing_free_beta`, `log_app_open`,
`log_client_error` and the kiosk RPCs below is a bug.

## Kiosk RPCs (public on purpose)

The shared kiosk tablet has no signed-in user, so these run as `anon`
(`20261215120000_kiosk_clock_in.sql`). Each one proves itself with a secret
instead of a session (how a tablet gets to the kiosk and pairs — sign-in link,
QR scan, App Links: [kiosk.md](kiosk.md)):

| Function | Needs | Reveals / does |
| --- | --- | --- |
| `kiosk_pair(p_code)` | a one-time pairing code (8 chars, 10 min, single use, stored as SHA-256) | the device token, once. 10 wrong codes per IP in 15 min → `rate_limited` (`login_attempts`). |
| `kiosk_info(p_token)` | the device token (64 hex, stored as SHA-256) | org + location name, member first name + last initial, "has a PIN" — no emails, ids of other orgs, or PIN hashes. |
| `kiosk_board(p_token)` | the device token, and the device's "show who is at work" setting on | who is clocked in at this location (since when), today's published rota here. |
| `kiosk_clock(p_token, p_user, p_pin)` | the device token + the member's PIN (bcrypt) | clocks that member in/out at the device's location. 5 wrong PINs per member per device in 15 min → member locked 15 min; 20 per device → device locked; 30 calls/min per device → `rate_limited`. Only "Wrong PIN" is ever said, also when no PIN is set. |

All four refuse revoked devices and orgs without timesheets (Team+). When the
location has the venue-network check on, `kiosk_info`, `kiosk_board` and
`kiosk_clock` also answer `network_required` to calls from outside its saved
networks, so a token copied off the tablet is useless elsewhere (`kiosk_pair` is
not bound). Only on/off-site flags and times are stored, never the IP. The tables
behind them (`kiosk_devices`, `member_kiosk_pin`, `kiosk_pin_attempts`) have RLS
on and no policies — no client role can read a hash.

## Indexes

Keep an index on every foreign-key column, even if the "Unused Index" advisor flags
it. Without one, deleting a profile, organization or location seq-scans the child
table. Drop an index only if it backs no FK or constraint and no query uses it.
See `20261125150000_db_security_lockdown.sql`.
