import type { useTranslation } from '@shared/preferences/PreferencesContext';
import { fmtLeaveHours } from '@features/schedule/timeOffShared';
import { AGREEMENT_VACATION_MIN_WORKED_HOURS } from '@shared/labourLaw';
import type { LeaveBalance } from './leaveService';

/**
 * --- VACATION BALANCE TEXT ---
 * One place for how a vacation balance reads, so the balances table, the
 * member's own line and the request form say the same thing. A DPP / DPČ
 * person under 80 h worked this year has no vacation yet: they see "earned
 * from 80 h (34 h to go)" instead of a meaningless "0 h of 0 h".
 */

type T = ReturnType<typeof useTranslation>;

/** Yearly entitlement + adjustments (what "x of y" counts against). */
export const vacationTotal = (b: LeaveBalance) => b.vacation_entitlement + b.vacation_adjust;

export const isAgreementRow = (b: LeaveBalance) => b.contract_type === 'dpp' || b.contract_type === 'dpc';

export const vacationNotYet = (b: LeaveBalance) => b.vacation_status === 'agreement_not_yet_eligible';

/** Not yet entitled and nothing else on the balance (no carry-over, nothing taken): only the threshold is worth showing. */
export const vacationOnlyThreshold = (b: LeaveBalance) => vacationNotYet(b) && vacationTotal(b) === 0 && b.vacation_used === 0;

/** "nárok od 80 h (zbývá 34 h)" — short, for the balances table. */
export const agreementNotYetShort = (b: LeaveBalance, t: T) =>
    t('leave.agreementNotYet', { min: fmtLeaveHours(AGREEMENT_VACATION_MIN_WORKED_HOURS), n: fmtLeaveHours(b.vacation_hours_missing) });

/** The member's own line: "Zbývá dovolené: 96 h z 160 h", or the DPP / DPČ threshold. */
export function ownVacationText(b: LeaveBalance, t: T): string {
    if (vacationOnlyThreshold(b)) {
        return t('timeoff.balanceAgreementNotYet', { min: fmtLeaveHours(AGREEMENT_VACATION_MIN_WORKED_HOURS), n: fmtLeaveHours(b.vacation_hours_missing) });
    }
    const line = t('timeoff.balanceVacation', { left: fmtLeaveHours(b.vacation_left), total: fmtLeaveHours(vacationTotal(b)) });
    return vacationNotYet(b) ? `${line} · ${agreementNotYetShort(b, t)}` : line;
}
