import { ListChecksIcon } from '@phosphor-icons/react';
import type { ScheduledShift } from '@shared/types';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { formatDateLong } from '@shared/utils/date';
import { MeterFill } from '@shared/motion/pieces';
import { Rolling } from '@shared/motion/Rolling';

/**
 * --- THIS MONTH'S PLAN (Overview) ---
 * Shifts worked vs. shifts on the published rota for the month, with what's
 * still ahead ("3 left · next Fri 20 Nov"). Counted in shifts, not hours: many
 * rota entries are all-day, which carry no planned duration.
 */
const THREE_H = 3 * 60 * 60 * 1000;

export function MonthPlanCard({
    planned,
    worked,
    now,
    clockedInAt = null,
}: {
    planned: ScheduledShift[];
    worked: number;
    now: number;
    /** started_at of the running clock-in, if any — it already counts as worked. */
    clockedInAt?: string | null;
}) {
    // The planned shift being worked right now (closest start within ±3 h of the
    // clock-in, as auto-end matches) is in "worked" already — not also "left".
    const inProgressId = (() => {
        if (!clockedInAt) return null;
        const at = new Date(clockedInAt).getTime();
        let best: { id: string; d: number } | null = null;
        for (const s of planned) {
            const d = Math.abs(new Date(s.starts_at).getTime() - at);
            if (d <= THREE_H && (!best || d < best.d)) best = { id: s.id, d };
        }
        return best?.id ?? null;
    })();
    const t = useTranslation();
    const upcoming = planned.filter((s) => s.id !== inProgressId && new Date(s.ends_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const pct = planned.length > 0 ? Math.min(100, (worked / planned.length) * 100) : 0;

    return (
        <div className="glass rounded-2xl p-4">
            <h2 className="flex items-center gap-1.5 text-label text-ink-soft dark:text-slate-400">
                <ListChecksIcon weight="bold" className="size-3.5 text-emerald-600 dark:text-emerald-300" /> {t('overview.plan')}
            </h2>
            {planned.length === 0 ? (
                <p className="mt-3 text-meta text-ink-soft dark:text-slate-400">{t('overview.planNone')}</p>
            ) : (
                <>
                    <p className="mt-2.5 text-metric text-ink dark:text-white">
                        <Rolling value={t('overview.planWorked', { worked, planned: planned.length })} />
                    </p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/6 dark:bg-white/8">
                        <MeterFill percent={pct} className="bg-linear-to-r from-emerald-500 to-emerald-400" />
                    </div>
                    <p className="mt-2 text-caption text-ink-soft dark:text-slate-400">
                        {upcoming.length > 0
                            ? `${t('overview.planLeft', { n: upcoming.length })} · ${t('overview.planNext', { date: formatDateLong(upcoming[0].starts_at) })}`
                            : t('overview.planDone')}
                    </p>
                </>
            )}
        </div>
    );
}
