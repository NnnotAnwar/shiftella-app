import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { BellRingingIcon, CheckCircleIcon, ChecksIcon, CircleIcon, DownloadSimpleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { useEntitlements, useUpgradeNudge } from '@features/billing/useBilling';
import { Modal } from '@features/admin/components/Modal';
import { can } from '@shared/auth/permissions';
import { Button } from '@shared/components/Button';
import { usePreferences, useTranslation } from '@shared/preferences/PreferencesContext';
import { formatDateTime, monthLong } from '@shared/utils/date';
import { saveOrShareFile } from '@shared/utils/shareExport';
import { csvDecimalComma } from '@shared/utils/csv';
import { safeFileStem } from '@shared/utils/files';
import type { ScheduledShift } from '@shared/types';
import { readLogCsv, readState, readSummary, sortForSheet, type RotaReadRow, type RotaReadState } from './rotaReadLog';
import { useRemindRota, useRotaReadStatus } from './useRotaReadLog';

/**
 * --- ROTA READ CHIP (manager) ---
 * "Přečetlo 7 / 9" next to the month picker once the month has published
 * shifts. Tap → a sheet: who confirmed reading the rota (and when), who hasn't,
 * whose confirmation is outdated by a later change, plus "Remind" and a CSV
 * export as evidence for an inspection. Team plan (part of the exports).
 */

/** Cheap signature of the published rota on screen — refetch when it changes. */
function rotaVersion(shifts: Pick<ScheduledShift, 'id' | 'user_id' | 'starts_at' | 'ends_at' | 'published'>[]): string {
    let h = 0;
    let n = 0;
    for (const s of shifts) {
        if (!s.published) continue;
        n++;
        const key = `${s.id}|${s.user_id}|${s.starts_at}|${s.ends_at}`;
        for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    }
    return `${n}:${h}`;
}

const STATE_STYLE: Record<RotaReadState, { Icon: typeof CheckCircleIcon; cls: string }> = {
    read: { Icon: CheckCircleIcon, cls: 'text-emerald-600 dark:text-emerald-300' },
    stale: { Icon: WarningCircleIcon, cls: 'text-amber-600 dark:text-amber-400' },
    unread: { Icon: CircleIcon, cls: 'text-ink-soft dark:text-slate-400' },
};

export function RotaReadChip({ monthKey, shifts }: { monthKey: string; shifts: ScheduledShift[] }) {
    const { user } = useAuthContext();
    const t = useTranslation();
    const ent = useEntitlements();
    const nudge = useUpgradeNudge();
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);

    const version = useMemo(() => rotaVersion(shifts), [shifts]);
    const hasPublished = version !== `0:0`;
    const status = useRotaReadStatus(monthKey, { enabled: !!user && can(user, 'rota.view') && hasPublished, version });
    const rows = useMemo(() => status.data ?? [], [status.data]);
    const sum = readSummary(rows);
    if (!hasPublished || rows.length === 0) return null;

    const all = sum.read === sum.total;
    const label = t('rotaRead.chip', { read: sum.read, total: sum.total });

    return (
        <>
            <button
                type="button"
                onClick={() => (ent.can('exports') ? setOpen(true) : nudge('exports'))}
                title={label}
                aria-label={label}
                className={`glass flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-meta font-semibold tabular-nums active:scale-95 transition-all ${
                    all ? 'text-emerald-700 dark:text-emerald-300' : 'text-ink dark:text-white'
                }`}
            >
                <ChecksIcon weight="bold" className={`size-4 ${all ? 'text-emerald-500' : 'text-ink-soft dark:text-slate-400'}`} aria-hidden />
                <span className="hidden sm:inline">{t('rotaRead.chipWord')}</span>
                <span>
                    {sum.read} / {sum.total}
                </span>
                {sum.stale > 0 && <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />}
            </button>
            <AnimatePresence>{open && <RotaReadSheet monthKey={monthKey} rows={rows} onClose={close} />}</AnimatePresence>
        </>
    );
}

function RotaReadSheet({ monthKey, rows, onClose }: { monthKey: string; rows: RotaReadRow[]; onClose: () => void }) {
    const t = useTranslation();
    const { user } = useAuthContext();
    const { language } = usePreferences();
    const remind = useRemindRota();
    const sorted = useMemo(() => sortForSheet(rows), [rows]);
    const sum = readSummary(rows);
    // The server never reminds the sender themself.
    const toRemind = rows.filter((r) => readState(r) !== 'read' && r.user_id !== user?.id).length;
    const [y, m] = monthKey.split('-').map(Number);
    const month = monthLong(new Date(y, m - 1, 1));
    const stateLabel: Record<RotaReadState, string> = {
        read: t('rotaRead.state.read'),
        unread: t('rotaRead.state.unread'),
        stale: t('rotaRead.state.stale'),
    };

    const downloadCsv = () => {
        const text = readLogCsv(
            rows,
            monthKey,
            {
                member: t('rotaRead.col.member'),
                month: t('rotaRead.col.month'),
                shifts: t('rotaRead.col.shifts'),
                published: t('rotaRead.col.published'),
                changed: t('rotaRead.col.changed'),
                acknowledged: t('rotaRead.col.acknowledged'),
                status: t('rotaRead.col.status'),
                state: stateLabel,
            },
            // Same rule as the timesheet / payroll CSVs: `;` for cs / sk / uk Excel (uk used to get `,`).
            csvDecimalComma(language),
        );
        void saveOrShareFile({ fileName: `${safeFileStem(`${t('rotaRead.fileStem')}_${monthKey}`)}.csv`, mime: 'text/csv;charset=utf-8', text }, t('rotaRead.title', { month }));
    };

    return (
        <Modal title={t('rotaRead.title', { month })} subtitle={t('rotaRead.subtitle', { read: sum.read, total: sum.total })} onClose={onClose}>
            <div className="space-y-3">
                <p className="text-meta text-ink-soft dark:text-slate-400">{t('rotaRead.hint')}</p>
                <ul className="max-h-[50vh] divide-y divide-ink/5 overflow-y-auto rounded-xl bg-white/55 ring-1 ring-ink/5 dark:divide-white/6 dark:bg-white/4 dark:ring-white/6">
                    {sorted.map((r) => {
                        const s = readState(r);
                        const { Icon, cls } = STATE_STYLE[s];
                        return (
                            <li key={r.user_id} className="flex items-start gap-2 px-3 py-2">
                                <Icon weight={s === 'unread' ? 'regular' : 'fill'} className={`mt-0.5 size-4 shrink-0 ${cls}`} aria-hidden />
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                        <span className="break-words text-meta font-semibold text-ink dark:text-white">{r.member_name || '—'}</span>
                                        <span className={`text-caption font-semibold tabular-nums ${cls}`}>
                                            {s === 'read' ? formatDateTime(r.acknowledged_at) : stateLabel[s]}
                                        </span>
                                    </div>
                                    <p className="text-caption tabular-nums text-ink-soft dark:text-slate-400">
                                        {[
                                            r.first_published_at ? t('rotaRead.publishedAt', { at: formatDateTime(r.first_published_at) }) : t('rotaRead.publishedUnknown'),
                                            r.last_change_at && r.last_change_at !== r.first_published_at ? t('rotaRead.changedAt', { at: formatDateTime(r.last_change_at) }) : null,
                                            s === 'stale' && r.acknowledged_at ? t('rotaRead.readAt', { at: formatDateTime(r.acknowledged_at) }) : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button size="sm" variant="secondary" icon={DownloadSimpleIcon} onClick={downloadCsv}>
                        {t('rotaRead.csv')}
                    </Button>
                    <Button
                        size="sm"
                        icon={BellRingingIcon}
                        loading={remind.isPending}
                        disabled={toRemind === 0}
                        onClick={() => remind.mutate(monthKey)}
                    >
                        {t('rotaRead.remind')} ({toRemind})
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
