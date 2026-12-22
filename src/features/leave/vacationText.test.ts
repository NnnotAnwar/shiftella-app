import { describe, expect, it, vi } from 'vitest';

vi.mock('@shared/api/supabaseClient', () => ({ supabase: {} }));
import { LeaveBalanceSchema } from './leaveService';
import { ownVacationText, vacationOnlyThreshold } from './vacationText';

const t = ((k: string, v?: Record<string, string | number>) => (v ? `${k}:${Object.values(v).join(',')}` : k)) as Parameters<typeof ownVacationText>[1];

const base = {
    user_id: 'u1', name: 'Me', weekly_hours: 20, vacation_entitlement: 0, vacation_custom: false, vacation_adjust: 0, vacation_used: 0,
    vacation_pending: 0, vacation_left: 0, comp_earned: 0, comp_adjust: 0, comp_used: 0, comp_pending: 0, comp_left: 0,
};

describe('vacation balance text', () => {
    it('an older backend without the new columns parses as HPP / standard', () => {
        const b = LeaveBalanceSchema.parse({ ...base, weekly_hours: 40, vacation_entitlement: 160, vacation_left: 160 });
        expect(b).toMatchObject({ contract_type: 'hpp', vacation_status: 'standard', worked_hours_ytd: 0, vacation_hours_missing: 0 });
        expect(ownVacationText(b, t)).toBe('timeoff.balanceVacation:160\u00a0h,160\u00a0h');
    });

    it('DPP under 80 h: only the threshold and the hours to go', () => {
        const b = LeaveBalanceSchema.parse({ ...base, contract_type: 'dpp', worked_hours_ytd: 46, vacation_status: 'agreement_not_yet_eligible', vacation_hours_missing: 34 });
        expect(vacationOnlyThreshold(b)).toBe(true);
        expect(ownVacationText(b, t)).toBe('timeoff.balanceAgreementNotYet:80\u00a0h,34\u00a0h');
    });

    it('DPP under 80 h with a carry-over: the balance, then the threshold', () => {
        const b = LeaveBalanceSchema.parse({
            ...base, contract_type: 'dpp', vacation_adjust: 8, vacation_left: 8, vacation_status: 'agreement_not_yet_eligible', vacation_hours_missing: 34,
        });
        expect(ownVacationText(b, t)).toBe('timeoff.balanceVacation:8\u00a0h,8\u00a0h · leave.agreementNotYet:80\u00a0h,34\u00a0h');
    });

    it('DPČ over 80 h reads like anyone else', () => {
        const b = LeaveBalanceSchema.parse({ ...base, contract_type: 'dpc', worked_hours_ytd: 212, vacation_entitlement: 16, vacation_left: 12, vacation_used: 4, vacation_status: 'agreement' });
        expect(ownVacationText(b, t)).toBe('timeoff.balanceVacation:12\u00a0h,16\u00a0h');
    });

    it('an unknown status from a newer backend falls back to standard', () => {
        expect(LeaveBalanceSchema.parse({ ...base, vacation_status: 'something_new', contract_type: 'xyz' })).toMatchObject({ vacation_status: 'standard', contract_type: 'hpp' });
    });
});
