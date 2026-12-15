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

- Rota warnings: DPP over 300 h a year, DPČ over 20 h a week on average, shifts
  over 12 h, overtime over 8 h a week or 150 h a year.
- Publish notice: a warning when a published period starts sooner than 14, 7 or
  3 days away, depending on the contract and the konto setting.
- DPP / DPČ vacation entitlement in leave balances.
- Payroll export broken down by contract type, with the insurance thresholds.
