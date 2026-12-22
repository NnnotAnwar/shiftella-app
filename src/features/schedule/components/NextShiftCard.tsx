import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarBlankIcon, CaretRightIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { useShiftContext } from '@features/shifts/ShiftContext';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { formatTime, formatWeekdayShort } from '@shared/utils/date';
import { scheduleService } from '../scheduleService';
import { useShiftConfirmations } from '../confirmation/useShiftConfirmations';

/**
 * --- NEXT SHIFT CARD (dashboard) ---
 * The member's next rostered shift within a week — date, time (or all-day) and
 * location — right on the home screen, linking to the full schedule. A
 * published shift can be confirmed ("Got it") right here.
 */
const WORKING_MATCH_MS = 3 * 60 * 60 * 1000;

export function NextShiftCard() {
    const { user } = useAuthContext();
    const { locations, activeShift } = useShiftContext();
    const t = useTranslation();
    const { confirmedIds, confirm } = useShiftConfirmations(user);

    const q = useQuery({
        queryKey: ['next-shift', user?.id],
        enabled: !!user,
        staleTime: 5 * 60 * 1000,
        queryFn: async () => {
            const now = new Date();
            const horizon = new Date(now);
            horizon.setDate(horizon.getDate() + 7);
            const all = await scheduleService.getRange(
                new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
                horizon.toISOString(),
            );
            return all
                .filter((s) => s.user_id === user!.id && s.published && new Date(s.ends_at).getTime() > Date.now()) // planners also read drafts
                .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        },
    });

    // While clocked in, the ONE planned shift being worked is not the "next" one:
    // the closest start within ±3 h of the clock-in (as auto-close matches), or an
    // all-day shift that day. A later split shift the same day still shows.
    const working = activeShift ? new Date(activeShift.started_at) : null;
    let workedId: string | null = null;
    if (working && q.data) {
        let best = WORKING_MATCH_MS + 1;
        for (const s of q.data) {
            const gap = s.all_day
                ? new Date(s.starts_at).toDateString() === working.toDateString()
                    ? 0
                    : Infinity
                : Math.abs(new Date(s.starts_at).getTime() - working.getTime());
            if (gap < best) {
                best = gap;
                workedId = s.id;
            }
        }
    }
    const next = q.data?.find((s) => s.id !== workedId) ?? null;
    if (!next) return null;

    const locName = next.location_id
        ? locations.find((l) => l.id === next.location_id)?.name ?? '—'
        : t('schedule.noLocation');
    const day = new Date(next.starts_at).toDateString();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const when =
        day === new Date().toDateString()
            ? t('common.today')
            : day === tomorrow.toDateString()
              ? t('common.tomorrow')
              : formatWeekdayShort(next.starts_at);
    const time = next.all_day ? t('schedule.allDay') : `${formatTime(next.starts_at)}–${formatTime(next.ends_at)}`;

    const confirmed = confirmedIds.has(next.id);

    return (
        <div className="glass group mb-3 flex items-center gap-2.5 rounded-xl px-3 py-2 transition-transform duration-200 hover:-translate-y-px">
        <Link to="/schedule" className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
                <CalendarBlankIcon weight="duotone" className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-eyebrow text-ink-soft dark:text-slate-400">{t('schedule.nextShift')}</span>
                <span className="mt-0.5 block break-words text-meta font-semibold text-ink dark:text-white">
                    {when} · {time} · {locName}
                </span>
            </span>
            <CaretRightIcon
                weight="bold"
                className="size-3.5 shrink-0 text-ink-soft transition-transform duration-200 group-hover:translate-x-0.5 dark:text-slate-400"
            />
        </Link>
        {next.published &&
            (confirmed ? (
                <span className="flex shrink-0 items-center gap-1 text-meta font-semibold text-emerald-600 dark:text-emerald-300">
                    <CheckCircleIcon weight="fill" className="size-4" />
                    <span className="hidden sm:inline">{t('confirm.done')}</span>
                </span>
            ) : (
                <button
                    type="button"
                    onClick={() => confirm.mutate([next.id])}
                    disabled={confirm.isPending}
                    className="shrink-0 rounded-lg bg-emerald-500/12 px-2.5 py-1 text-meta font-semibold text-emerald-700 ring-1 ring-emerald-500/20 transition-colors hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-300"
                >
                    {t('confirm.action')}
                </button>
            ))}
        </div>
    );
}
