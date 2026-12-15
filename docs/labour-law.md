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
| DPP / DPČ vacation | fictitious **20 h week**. Entitled after **≥ 80 h** (4 × 20 h) worked in the year (since 2024) | § 77(2), (5); § 211–213 |

Every notice period can be changed by agreement with the employee, which is one
more reason to warn and not block.

## Insurance participation thresholds (monthly gross income)

| Year | DPP (25 % of the average wage, rounded down to 500 Kč) | DPČ (rozhodný příjem) |
| --- | --- | --- |
| 2024 | 10 500 Kč | 4 000 Kč |
| 2025 | 11 500 Kč | 4 500 Kč |
| 2026 | 12 000 Kč | 4 500 Kč |

`thresholdsFor(year)` falls back to the latest known year, so add the new row
every January.

## Rota warnings

On the Business plan (the `restRules` feature, the same gate as the rest rules)
the team rota warns while you plan. The rules are pure functions in
`src/features/schedule/labourRules.ts` (tests next to it), loaded by
`useLabourRules.ts` and shown by `SchedulePage` / `RosterGrid` /
`ScheduledShiftEditor`. Below Business nothing is shown.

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
text on phones. Help: article `rota-labour-law`.

## Built on this (next steps)

- DPP / DPČ vacation entitlement in leave balances.
- Payroll export broken down by contract type, with the insurance thresholds.
