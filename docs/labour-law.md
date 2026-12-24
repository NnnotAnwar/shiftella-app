# Czech labour law in Shiftella

Shiftella helps Czech employers stay inside zákon č. 262/2006 Sb., zákoník práce
(ZP), as amended through 2026. **It only warns. It never blocks saving or
publishing** (owner's rule): the employer may have agreed on something else with
the employee, and the employer decides.

The numbers live in one pure module, `src/shared/labourLaw.ts`, with tests in
`labourLaw.test.ts`. **Re-check them every January.** The insurance thresholds
change each year with the average wage, and the Labour Code is amended often.

## Contract types

| Code | Czech | Paragraph |
| --- | --- | --- |
| `hpp` | Pracovní smlouva (full or part time). The default. | § 33 ff. |
| `dpp` | Dohoda o provedení práce | § 75 |
| `dpc` | Dohoda o pracovní činnosti | § 76 |

Stored in `member_leave.contract_type` (migration `20261215100000`). A member
without a `member_leave` row is HPP.

- Read: RPC `member_contract_types()` returns every member of the active
  organization. Rota planners and Team / Timesheets / Requests viewers get
  everyone; anyone else gets only themself. Client: `useContractTypes()` in
  `src/features/leave/contractTypes.ts` returns `Map<userId, type>`, and
  `contractOf(map, id)` returns HPP for a missing entry.
- Write: RPC `set_member_contract(p_user, p_type)`. It needs Team CHANGE over
  people below you (a Head Admin may also set their own). Each change is logged
  in the Activity Log as `contract_changed`. Set in Team → edit member, or with
  the Excel / CSV import ("Typ smlouvy" column).

The organization setting `org_leave_settings.working_time_account` marks a
**konto pracovní doby** (§ 86–87). It is set in Team → Leave settings.

## Rules

| Rule | Value | Source |
| --- | --- | --- |
| DPP hours | max **300 h per calendar year** with one employer (all DPPs together) | § 75 |
| DPČ hours | max **half the statutory weekly time = 20 h/week**, on average over the agreement (at most 52 weeks) | § 76(2)–(3) |
| Rota notice, HPP | **14 days** before the period | § 84 |
| Rota notice, HPP with konto pracovní doby | **7 days** | § 84 |
| Rota notice, DPP / DPČ | **3 days** before the shift (since 1 Oct 2023) | § 74(2) |
| Ordered overtime | max **8 h/week** and **150 h per calendar year** | § 93(2) |
| Shift length | max **12 h** | § 83 |
| DPP / DPČ vacation | fictitious **20 h week**. Entitled after **≥ 80 h** (4 × 20 h) worked in the year (since 2024). See below | § 77(2), (5); § 211–213 |

Every notice period can be changed by agreement with the employee, which is one
more reason to warn and not block.

## Vacation on DPP / DPČ (since 1 Jan 2024)

Zákon 281/2023 Sb. (the "transposition" amendment) gave people on dohody paid
vacation from 1 January 2024. Shiftella computes it in `leave_balances`
(migration `20261215140000_agreement_vacation.sql`); the same formula is
mirrored in TypeScript as `agreementVacationHours()` in
`src/shared/labourLaw.ts` (tests in `labourLaw.test.ts`, used by the browser
demo's fake backend).

**The rules we rely on**

- § 77(2): the provisions on vacation (dovolená) now apply to work on DPP / DPČ.
- § 77(5): for the vacation rules, the person's weekly working time is a
  **fictitious 20 hours**, spread evenly over a five-day week (4 h a day).
- § 211–213 applied with that 20 h week: vacation for the calendar year arises
  once the agreement has lasted **at least 4 weeks** and the person has worked
  **at least 4 × the weekly time = 80 h** in that year with the employer. The
  entitlement is **1/52 of the yearly vacation for every whole weekly time
  worked** (every whole 20 h), and the yearly vacation is
  `vacation weeks × weekly time` (4 weeks by default, § 213(1); 5 for public
  employers, § 213(2)) = **80 h** with 4 weeks. Vacation is counted in hours
  and the result is **rounded up to whole hours**.

**Shiftella's formula** (per person and calendar year, DPP or DPČ, no explicit
`member_leave.vacation_hours` override):

```
worked  = clocked shifts that started in the year (Prague time), net of breaks (_net_hours)
if worked < 80 h:        entitlement = 0            status agreement_not_yet_eligible, missing = 80 − worked
else:                    blocks = min(floor(worked / 20), 52)
                         entitlement = ceil(blocks × vacation_weeks × 20 / 52)   status agreement
```

Examples with 4 weeks: 46 h → 0 (34 h to go); 80 h → 4 × 80 / 52 = 6.15 → 7 h;
100 h → 7.69 → 8 h; 300 h (the DPP yearly cap) → 23.08 → 24 h; 1 040 h → 80 h.

- An explicit "Vacation per year" on the member (`vacation_hours`) replaces the
  formula (status `custom`), like for HPP. Adjustments (carry-over,
  corrections) add on top as usual.
- `_weekly_hours(user)` returns the member's own weekly hours if set, else
  **20 for DPP / DPČ**, else the organization default, else 40. So a day of
  vacation on a weekday without a planned shift takes 20 / 5 = **4 h** for an
  agreement person (the planned shift's hours when there is one, like HPP), and
  an all-day mark counts 4 h in the owner analytics.
- `leave_balances` also returns `contract_type`, `worked_hours_ytd`,
  `vacation_status` (`standard` | `custom` | `agreement` |
  `agreement_not_yet_eligible`) and `vacation_hours_missing`. The UI shows
  "x h z y h" or "nárok od 80 h (zbývá 34 h)" to managers (Balances) and to the
  person themself (Time off card, request form).
- HPP is unchanged: `weekly hours × vacation weeks`.
- As everywhere: **it only informs.** A vacation request over the balance gets
  the usual warning, never a block.

**Not verified / simplifications — check with a payroll accountant**

- Paragraph numbers are from the consolidated text as we understand it; the
  exact subsections (especially where the rounding-up rule and the "4 weeks +
  4 × weekly time" condition sit, § 211 vs § 212) were not checked against the
  official Sbírka text.
- **Rounding**: we round **up to whole hours** (the Labour Code's rule for
  vacation hours, which also never short-changes the employee). The first brief
  suggested 0.5 h; change `_agreement_vacation_hours` and
  `agreementVacationHours` together if the accountant says otherwise.
- **The 4-week condition is not checked**: Shiftella does not store when an
  agreement started or ended. Someone who reaches 80 h within less than 4 weeks
  of a new agreement is shown as entitled.
- **"Worked" = clocked shifts only.** The law also counts some excused absences
  as worked time (§ 216), and hours worked on an earlier agreement with the same
  employer in the year may count too. Neither is included: fix it with an
  adjustment or an explicit yearly value.
- Several agreements with the same employer, or a switch HPP ↔ DPP during the
  year, are not split: the contract type stored now applies to the whole year.
- Shifts are attributed to the year they **start** in (a night shift over New
  Year's Eve counts for the old year).

## Insurance participation thresholds (monthly gross income)

| Year | DPP (25 % of the average wage, rounded down to 500 Kč) | DPČ (rozhodný příjem) |
| --- | --- | --- |
| 2024 | 10 500 Kč | 4 000 Kč |
| 2025 | 11 500 Kč | 4 500 Kč |
| 2026 | 12 000 Kč | 4 500 Kč |

`thresholdsFor(year)` falls back to the latest known year, so add the new row
every January.

## Rota warnings

On the Team plan and up (the `restRules` feature, the same gate as the rest rules;
moved from Business on 2026-12-15)
the team rota warns while you plan. The rules are pure functions in
`src/features/schedule/labourRules.ts` (tests next to it), loaded by
`useLabourRules.ts` and shown by `SchedulePage` / `RosterGrid` /
`ScheduledShiftEditor`. On Free nothing is shown. Only people who may change the
rota (`rota.edit`) see them: not employees, not managers who only view it.

Hours are **net** everywhere: 30 min break per started 6 h
(`calculateNetHours`, SQL `_net_hours`), an all-day mark counts weekly hours / 5
(the rota-cost rule). "Worked" hours come from clocked `shifts` via the RPC
`member_hours_ytd(p_year)` (migration `20261215150000`): net hours per member
and ISO week (Monday, Europe/Prague) of the year, for rota readers and
Superadmins, active org only. Planned shifts count from **now** on, so nothing
is counted twice.

| Rule | Formula | Shown as |
| --- | --- | --- |
| § 83 shift length | a timed shift's net hours > 12 (all contract types) | rose ring on the cell |
| § 75 DPP year | `worked this year + planned from now to 31 Dec` ≥ 270 h (90 %) | amber row badge "DPP: 276 h z 300 h za rok" |
| | … > 300 h | rose row badge "překročeno o 12 h"; rose ring on every shift from the one that crosses 300 h |
| § 76 DPČ average | `(worked this year + planned from now to the end of the visible month) / weeks` > 20, where weeks = from the Monday of the person's first worked (or planned) week this year — not 1 Jan, so a newcomer isn't diluted — to the end of the visible month (at least 1 week) | amber row badge "DPČ: průměr 23 h/týden" |
| § 93 overtime week (HPP) | planned net hours in an ISO week of the visible month − the member's weekly hours > 8 | amber row badge + amber ring on the shifts past the 8 h |
| § 93 overtime year (HPP) | Σ over the ISO weeks of the year of max(0, worked + planned-from-now − weekly hours) > 150 | amber row badge |
| § 84 / § 74(2) notice | publishing drafts that start in less than 14 / 7 (konto) / 3 (DPP, DPČ) days | a confirm before publishing ("Přesto zveřejnit" / Cancel) listing who and how many |
| | changing or removing a **published** shift that starts inside that period | amber note in the day editor (drafts never warn) |

Why the DPČ average works this way: § 76(3) averages over the whole agreement,
at most 52 weeks. Shiftella doesn't store when an agreement started, so the
calendar year to date is the stand-in; a calendar year is ≈ 52 weeks, so it
stays inside the cap.

Known simplifications: weekly hours come from `member_leave` (which rota
planners without Requests access may not read — then the org default counts,
as in the rota cost); work beyond a part-timer's shorter week counts as
overtime, as in the rota cost; only hours in Shiftella count (§ 75 counts all
DPPs with the employer). The chip "Zákoník práce: N" above the grid lists every
warning for the people on screen (with the rest-rule ones) — tap for the full
text on phones. Help: article `rota-warnings`.

## Rota read log (proof for § 84)

Migration `20261215130000_rota_read_log.sql`, UI in
`src/features/schedule/readLog/`.

- `scheduled_shifts.published_at`: set by a trigger when a row becomes
  published (any path). Rows published before the migration stay NULL.
- `rota_changes`: per member and Prague month, the last time their published
  rota changed (published, moved, re-timed, handed over, removed). Trigger-kept.
- `rota_acknowledgements`: one row per member and month. `acknowledge_rota(month)`
  writes it with `published_version` = the member's last change at that moment.
  A later change makes it **stale** (shown as "changed after reading"); the row
  is never deleted. Only the RPC writes, so the times can't be back-dated.
- `rota_read_status(month)`: rota readers see the org, others their own row.
  `remind_rota_ack(month)` notifies who hasn't read it (once per 12 h each).
- Managers: chip "Přečetlo 7 / 9" by the month picker → sheet + CSV for SÚIP.
  Members: a one-tap line on Home and in "My shifts". Team plan (`exports`).

## Built on this (next steps)

- ~~Rota warnings and the publish notice.~~ Done, see "Rota warnings" above.
- ~~DPP / DPČ vacation entitlement in leave balances.~~ Done, see above.
- Payroll export broken down by contract type, with the insurance thresholds.
