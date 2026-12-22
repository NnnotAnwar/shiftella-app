import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileXlsIcon, FileCsvIcon, FileCodeIcon, WarningIcon } from '@phosphor-icons/react';

import { Modal } from '@features/admin/components/Modal';
import { Button } from '@shared/components/Button';
import { Input } from '@shared/components/Input';
import { useAuthContext } from '@features/auth/AuthContext';
import { can } from '@shared/auth/permissions';
import { useEntitlements } from '@features/billing/useBilling';
import { usePreferences, useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';
import { saveOrShareFile } from '@shared/utils/shareExport';
import type { Profile } from '@shared/types';
import { INTL_LOCALE } from '@shared/i18n/translations';
import { isAgreement, STATUTORY_WEEKLY_HOURS, type ContractType } from '@shared/labourLaw';
import { scheduleService } from '@features/schedule/scheduleService';
import { holidayService } from '@features/schedule/holidays/holidayService';
import { wageService } from '@features/wages/wageService';
import { contractOf, useContractTypesQuery } from '@features/leave/contractTypes';
import { useLeaveSettings, useMemberWeeklyHours } from '@features/leave/useLeave';
import { buildPayrollReport, monthRange, payrollDataFrom, type PayrollRow, type PayrollWage } from './payrollAggregate';
import { buildPayrollFile, rowNotes, type PayrollFormat } from './payrollExport';
import { payrollService } from './payrollService';
import { canSetPersonalNumber, usePersonalNumbers } from './personalNumbers';
import { userError } from '@shared/utils/userError';

const EMPTY_CONTRACTS: ReadonlyMap<string, ContractType> = new Map();

/**
 * --- PAYROLL EXPORT ("Podklady pro mzdy") ---
 * One dialog, three one-tap downloads for the month: Excel (any accountant),
 * CSV, and the Money S3 attendance XML. Money pairs people by osobní číslo —
 * stored on the member (member_payroll, see personalNumbers.ts); people who may
 * manage a member can fill it in right here, saved when the field loses focus.
 * The month is loaded when the dialog opens, so it can show the checks first
 * (overtime, DPP/DPČ hours, insurance thresholds) — amber notes, never a block.
 *
 * Permissions: the page is timesheets.view; time off comes through RLS
 * (requests/rota read); hourly rates only for wages.edit holders on a plan
 * with wages — RLS still decides which rates come back.
 */

function memberName(m: Profile): string {
    return [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username;
}

export function PayrollExportModal({ month, members, onClose }: { month: string; members: Profile[]; onClose: () => void }) {
    const { user } = useAuthContext();
    const t = useTranslation();
    const { language } = usePreferences();
    const ent = useEntitlements();
    const { numbers, save } = usePersonalNumbers();
    // Edited, not yet confirmed values — the export uses them right away.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState<PayrollFormat | null>(null);
    const showWages = !!user && can(user, 'wages.edit') && ent.can('wages');
    const contractsQ = useContractTypesQuery();
    const contracts = contractsQ.data ?? EMPTY_CONTRACTS;
    const weekly = useMemberWeeklyHours();
    const settings = useLeaveSettings();
    const agreementIds = useMemo(() => members.filter((m) => isAgreement(contractOf(contracts, m.id))).map((m) => m.id), [members, contracts]);

    // Loaded once per open (and month): the preview and all three files use it.
    const data = useQuery({
        queryKey: ['payroll', user?.organization_id ?? '', month, showWages, agreementIds.join(',')],
        enabled: !!user && !contractsQ.isLoading,
        gcTime: 0,
        queryFn: async () => {
            const { last } = monthRange(month);
            const { weeksFrom } = payrollDataFrom(month);
            const [shifts, timeOff, wages] = await Promise.all([
                payrollService.getShifts(month, agreementIds),
                // From the first overtime week: absences there lower that week's limit.
                scheduleService.getTimeOff(weeksFrom, last),
                showWages && user ? wageService.getForOrg(user.organization_id) : Promise.resolve([]),
            ]);
            // Holidays over every absence's whole range (cross-month leave is split by working days).
            const from = timeOff.reduce((a, x) => (x.starts_on < a ? x.starts_on : a), weeksFrom); // weeksFrom ≤ the 1st
            const to = timeOff.reduce((a, x) => (x.ends_on > a ? x.ends_on : a), last);
            const holidays = await holidayService.getHolidays(from, to);
            return {
                shifts,
                timeOff,
                holidays: new Set(holidays.map((h) => h.holiday_date)),
                wages: showWages ? new Map<string, PayrollWage>(wages.map((w) => [w.user_id, { rate: w.hourly_rate, currency: w.currency }])) : null,
            };
        },
    });

    const commit = (userId: string) => {
        const value = drafts[userId];
        if (value === undefined) return;
        const dropDraft = () =>
            setDrafts((d) => {
                const next = { ...d };
                delete next[userId];
                return next;
            });
        if (value.trim() === (numbers.get(userId) ?? '')) return dropDraft();
        save.mutate(
            { userId, value },
            {
                onSuccess: dropDraft,
                onError: (e) => {
                    dropDraft();
                    toast(e instanceof Error && e.message === 'PERSONAL_NUMBER_TAKEN' ? t('payroll.numberTaken', { number: value.trim() }) : t('common.actionFailed'), 'error');
                },
            },
        );
    };

    const report = useMemo(() => {
        if (!data.data) return null;
        const { shifts, timeOff, holidays, wages } = data.data;
        return buildPayrollReport({
            month,
            people: members.map((m) => ({ id: m.id, name: memberName(m), personalNumber: (drafts[m.id] ?? numbers.get(m.id) ?? '').trim() || null })),
            shifts,
            timeOff,
            holidays,
            wages,
            contracts,
            weeklyHours: (id) => weekly.data?.get(id) ?? settings.data?.weekly_hours ?? STATUTORY_WEEKLY_HOURS,
        });
    }, [data.data, month, members, drafts, numbers, contracts, weekly.data, settings.data]);

    const run = async (format: PayrollFormat) => {
        if (!report) return;
        setBusy(format);
        try {
            if (report.rows.length === 0) {
                toast(t('payroll.empty', { month }), 'info');
                return;
            }
            // cs / sk / uk Excel all expect ';' + decimal comma; only English gets ',' + '.'.
            const { file, missing } = await buildPayrollFile(format, report, t, { showWages, czech: language !== 'en' });
            if (format === 'money' && missing.length === report.rows.length) {
                toast(t('payroll.missingNumbers', { names: missing.join(', ') }), 'error');
                return;
            }
            await saveOrShareFile(file, `${t('payroll.title')} — ${month}`);
            if (missing.length > 0) toast(t('payroll.missingNumbers', { names: missing.join(', ') }), 'info');
            else toast(t('payroll.done'), 'success');
        } catch (e) {
            toast(userError(e, t), 'error');
        } finally {
            setBusy(null);
        }
    };

    const sorted = [...members].sort((a, b) => memberName(a).localeCompare(memberName(b), 'cs'));
    const waiting = !report && !data.error;
    const fmt = (n: number) => n.toLocaleString(INTL_LOCALE[language], { maximumFractionDigits: 2 });

    return (
        <Modal title={t('payroll.title')} subtitle={t('payroll.subtitle', { month })} onClose={onClose}>
            <div className="space-y-3">
                <div className="grid gap-2">
                    <Button variant="primary" size="md" icon={FileXlsIcon} loading={busy === 'excel' || waiting} disabled={!!busy || !report} onClick={() => run('excel')}>
                        {t('payroll.excel')}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="secondary" size="md" icon={FileCsvIcon} loading={busy === 'csv'} disabled={!!busy || !report} onClick={() => run('csv')}>
                            {t('payroll.csv')}
                        </Button>
                        <Button variant="secondary" size="md" icon={FileCodeIcon} loading={busy === 'money'} disabled={!!busy || !report} onClick={() => run('money')}>
                            {t('payroll.money')}
                        </Button>
                    </div>
                </div>
                <p className="text-caption text-ink-soft dark:text-slate-400">{t('payroll.pohodaHint')}</p>

                {data.error ? (
                    <p className="text-caption text-red-600 dark:text-red-400" role="alert">
                        {t('common.actionFailed')}
                    </p>
                ) : report ? (
                    <PayrollChecks rows={report.rows} showWages={showWages} fmt={fmt} />
                ) : null}

                <section className="space-y-2 pt-1">
                    <div>
                        <h3 className="text-small-strong text-ink dark:text-white">{t('payroll.personalNumbers')}</h3>
                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('payroll.moneyHint')}</p>
                    </div>
                    <ul className="max-h-64 overflow-y-auto divide-y divide-ink/5 dark:divide-white/6 -mx-1 px-1">
                        {sorted.map((m) => (
                            <li key={m.id} className="flex items-center gap-3 py-1.5">
                                <label htmlFor={`pn-${m.id}`} className="flex-1 min-w-0 truncate text-small text-ink dark:text-slate-200">
                                    {memberName(m)}
                                </label>
                                {canSetPersonalNumber(user, m) ? (
                                    <Input
                                        id={`pn-${m.id}`}
                                        className="w-28! h-9 text-right tabular-nums"
                                        maxLength={10}
                                        autoComplete="off"
                                        value={drafts[m.id] ?? numbers.get(m.id) ?? ''}
                                        onChange={(e) => setDrafts((d) => ({ ...d, [m.id]: e.target.value }))}
                                        onBlur={() => commit(m.id)}
                                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                                        placeholder="—"
                                    />
                                ) : (
                                    <span className="w-28 text-right text-small tabular-nums text-ink-soft dark:text-slate-400">{numbers.get(m.id) ?? '—'}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </Modal>
    );
}

/**
 * What the accountant should look at before the files go out: HPP overtime,
 * DPP hours this year near / over 300 h, DPČ above 20 h a week on average and
 * DPP / DPČ insurance participation. Amber notes only — nothing blocks.
 */
function PayrollChecks({ rows, showWages, fmt }: { rows: PayrollRow[]; showWages: boolean; fmt: (n: number) => string }) {
    const t = useTranslation();
    const { language } = usePreferences();
    const day = (iso: string) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'numeric' });
    };
    const flagged = rows
        .map((r) => {
            const notes = rowNotes(r, t, fmt, day);
            if (r.overtimeHours) notes.unshift(t('payroll.flagOvertime', { hours: fmt(r.overtimeHours) }));
            return { r, notes };
        })
        .filter((x) => x.notes.length > 0);
    const worked = rows.reduce((a, r) => a + r.workedHours, 0);
    const agreements = rows.filter((r) => r.contractType !== 'hpp').length;

    return (
        <section className="space-y-2 pt-1" aria-labelledby="payroll-checks">
            <div>
                <h3 id="payroll-checks" className="text-small-strong text-ink dark:text-white">
                    {t('payroll.checks')}
                </h3>
                <p className="text-caption text-ink-soft dark:text-slate-400">
                    {t('payroll.checksSummary', { people: rows.length, hours: fmt(Math.round(worked * 100) / 100), agreements })}
                </p>
            </div>
            {flagged.length === 0 ? (
                <p className="text-caption text-ink-soft dark:text-slate-400">{t('payroll.checksNone')}</p>
            ) : (
                <ul className="space-y-1.5 rounded-xl border border-amber-200/70 bg-amber-50 px-3 py-2.5 dark:border-amber-500/20 dark:bg-amber-500/10">
                    {flagged.map(({ r, notes }) => (
                        <li key={r.personId} className="flex items-start gap-2">
                            <WarningIcon size={14} weight="bold" className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
                            <div className="min-w-0">
                                <p className="text-small text-ink dark:text-slate-100">
                                    <span className="font-semibold">{r.name}</span>{' '}
                                    <span className="rounded-full bg-amber-500/12 px-1.5 text-caption font-semibold text-amber-700 dark:text-amber-300">
                                        {t(`contract.short.${r.contractType}`)}
                                    </span>
                                </p>
                                <p className="text-caption text-amber-800 dark:text-amber-200/90">{notes.join(' · ')}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            <p className="text-caption text-ink-soft dark:text-slate-400">
                {t('payroll.noteOvertime')}
                {showWages && agreements > 0 ? ` ${t('payroll.noteGross')}` : ''}
            </p>
        </section>
    );
}
