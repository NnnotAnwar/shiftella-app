import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheckIcon } from '@phosphor-icons/react';
import { scheduleService } from '@features/schedule/scheduleService';
import { timesheetService } from '@features/timesheets/timesheetService';
import { useLocationSettings } from '@features/locations/settings/useLocationSettings';
import { openingHours } from '@features/locations/settings/openingHours';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { buttonClass } from '@shared/components/buttonStyles';
import { FormError } from '@shared/components/FormError';
import { TimePicker } from '@shared/components/TimePicker';
import { formatDateNumeric, weekdayLong, weekdayShort } from '@shared/utils/date';
import { userError } from '@shared/utils/userError';
import type { Location, User } from '@shared/types';
import { cellKey, dateOfKey, nextWeekDays, plannedRows } from './weekPlan';

/** A bigger team is planned in the real rota: this grid is for getting the first few shifts down. */
const MAX_PEOPLE = 12;

/** Step 3: next week, people × days. A tap puts someone on a day; one time for all, changed later in the rota. */
export function WeekStep({ user, location, onDone }: { user: User; location: Location; onDone: () => Promise<void> }) {
    const t = useTranslation();
    const members = useQuery({ queryKey: ['schedule-members'], queryFn: () => timesheetService.getMembers() });
    const settings = useLocationSettings(user);
    const saved = settings.byLocation.get(location.id);
    const hours = openingHours(saved?.open_time, saved?.close_time);
    const [times, setTimes] = useState<{ start?: string; end?: string }>({});
    const start = times.start ?? hours?.open ?? '08:00';
    const end = times.end ?? hours?.close ?? '16:00';
    const [days] = useState(() => nextWeekDays(new Date()));
    const [cells, setCells] = useState<ReadonlySet<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // The owner first, then the team as the rota lists it.
    const people = useMemo(
        () => [...(members.data ?? [])].sort((a, b) => Number(b.id === user.id) - Number(a.id === user.id)),
        [members.data, user.id],
    );
    const toggle = (key: string) =>
        setCells((prev) => {
            const next = new Set(prev);
            if (!next.delete(key)) next.add(key);
            return next;
        });

    if (people.length > MAX_PEOPLE) {
        return <Link to="/schedule" className={buttonClass({})}>{t('setup.openRota')}</Link>;
    }

    const save = async () => {
        if (cells.size === 0) return setError(t('setup.pickDay'));
        if (start === end) return setError(t('setup.sameTimes'));
        setBusy(true);
        setError(null);
        try {
            const rows = plannedRows(cells, start, end);
            await scheduleService.createMany(user.organization_id, user.id, rows, { location_id: location.id });
            // They belong to this place's rota from now on, also in the months after. The shifts are what counts here.
            await Promise.allSettled([...new Set(rows.map((r) => r.user_id))].map((id) => scheduleService.addToRoster(user.organization_id, user.id, location.id, id)));
            await onDone();
        } catch (err) {
            setError(userError(err, t));
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">
                    {t('setup.nextWeek', { from: formatDateNumeric(dateOfKey(days[0])), to: formatDateNumeric(dateOfKey(days[6])) })}
                </p>
                <div className="flex items-center gap-1.5">
                    <TimePicker value={start} onChange={(v) => setTimes((x) => ({ ...x, start: v }))} aria-label={t('setup.shiftStart')} />
                    <span aria-hidden className="text-ink-soft dark:text-slate-400">–</span>
                    <TimePicker value={end} onChange={(v) => setTimes((x) => ({ ...x, end: v }))} aria-label={t('setup.shiftEnd')} />
                </div>
            </div>
            <ul className="space-y-2.5">
                {people.map((p) => {
                    const name = `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || p.username;
                    return (
                        <li key={p.id} className="sm:flex sm:items-center sm:gap-3">
                            <p className="mb-1 text-meta font-semibold text-ink [overflow-wrap:anywhere] sm:mb-0 sm:w-36 sm:shrink-0 dark:text-white">
                                {name}
                                {p.id === user.id && <span className="font-normal text-ink-soft dark:text-slate-400"> ({t('setup.you')})</span>}
                            </p>
                            <div role="group" aria-label={name} className="grid max-w-md flex-1 grid-cols-7 gap-1">
                                {days.map((day) => {
                                    const date = dateOfKey(day);
                                    const on = cells.has(cellKey(p.id, day));
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            aria-pressed={on}
                                            aria-label={`${name}, ${weekdayLong(date.getDay())} ${formatDateNumeric(date)}`}
                                            onClick={() => toggle(cellKey(p.id, day))}
                                            className={`flex h-11 min-w-0 flex-col items-center justify-center rounded-lg leading-tight ring-1 transition-colors ${
                                                on
                                                    ? 'bg-emerald-600 text-white ring-emerald-600'
                                                    : 'bg-white/70 text-ink-soft ring-ink/8 hover:bg-white dark:bg-white/5 dark:text-slate-300 dark:ring-white/10 dark:hover:bg-white/10'
                                            }`}
                                        >
                                            <span className="text-caption font-semibold">{weekdayShort(date)}</span>
                                            <span className="text-micro tabular-nums">{date.getDate()}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </li>
                    );
                })}
            </ul>
            <FormError message={error} />
            <Button onClick={save} loading={busy} disabled={!members.data} icon={CalendarCheckIcon} className="max-sm:w-full">
                {cells.size > 0 ? t('setup.saveWeekCount', { count: cells.size }) : t('setup.saveWeek')}
            </Button>
        </div>
    );
}
