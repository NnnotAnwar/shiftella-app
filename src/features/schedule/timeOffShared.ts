import type { useTranslation } from '@shared/preferences/PreferencesContext';
import type { TimeOff } from '@shared/types';
import { fmtDecimal, NBSP, unit } from '@shared/utils/numberFormat';
import { userError } from '@shared/utils/userError';

/** Shared bits of the time-off UI (Schedule card + Requests page + balances). */

export type LeaveKind = TimeOff['kind'];

/** Every absence type, in the order the pickers show them. */
export const LEAVE_KINDS: readonly LeaveKind[] = [
    'vacation',
    'sick',
    'ocr',
    'comp_time',
    'doctor',
    'unpaid',
    'sick_day',
    'business_trip',
    'home_office',
    'parental',
    'obstacle',
    'other',
];

/** What an organization offers until it picks its own (mirrors org_leave_settings' default). */
export const DEFAULT_ENABLED_KINDS: readonly LeaveKind[] = ['vacation', 'sick', 'ocr', 'comp_time', 'unpaid', 'doctor', 'other'];

export const KIND_KEYS = {
    vacation: 'timeoff.vacation',
    sick: 'timeoff.sick',
    other: 'timeoff.other',
    ocr: 'timeoff.ocr',
    comp_time: 'timeoff.comp_time',
    unpaid: 'timeoff.unpaid',
    doctor: 'timeoff.doctor',
    sick_day: 'timeoff.sick_day',
    business_trip: 'timeoff.business_trip',
    home_office: 'timeoff.home_office',
    parental: 'timeoff.parental',
    obstacle: 'timeoff.obstacle',
} as const satisfies Record<LeaveKind, string>;

/** Kinds that draw on a balance: vacation hours for the year, the náhradní volno bank. */
export const BALANCE_KINDS = new Set<LeaveKind>(['vacation', 'comp_time']);

/**
 * Does approving this leave clear the person's planned shifts on those days?
 * Mirrors clear_shifts_for_time_off (migration 20261222020300): not for work
 * elsewhere (home office, business trip) and not for part of one day.
 */
export const clearsRota = (kind: LeaveKind | undefined, partDay: boolean) => !partDay && kind !== 'home_office' && kind !== 'business_trip';

/** A single-day request with its own hours (the app sets hours only for "part of the day"). */
export const isPartDay = (e: Pick<TimeOff, 'hours_auto' | 'starts_on' | 'ends_on'>) => e.hours_auto === false && e.starts_on === e.ends_on;

/**
 * Does approved leave take the whole day off the rota (lock it for planning)?
 * The same rule as clearsRota / clear_shifts_for_time_off: not for work
 * elsewhere (home office, business trip), not for part of one day.
 */
export const leaveLocksDay = (e: Pick<TimeOff, 'kind' | 'hours_auto' | 'starts_on' | 'ends_on'>): boolean => clearsRota(e.kind, isPartDay(e));

export const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "7.5 h" / "7,5 h" / "8 год" — hours with at most one decimal, in the UI language. */
export const fmtLeaveHours = (h: number | null | undefined, unitLabel = unit('unit.h')) => `${fmtDecimal(h ?? 0, 1)}${NBSP}${unitLabel}`;

export type Translate = (key: Parameters<ReturnType<typeof useTranslation>>[0]) => string;

/** Localize service errors (overlap, already decided, a type the org doesn't offer, too many hours). */
export const leaveErr = (err: unknown, t: Translate): string => {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'TIMEOFF_OVERLAP') return t('timeoff.overlap');
    if (msg.includes('TIMEOFF_ALREADY_DECIDED')) return t('timeoff.alreadyDecided');
    if (msg.includes('TIMEOFF_KIND_DISABLED')) return t('timeoff.kindDisabled');
    if (msg.includes('TIMEOFF_HOURS')) return t('timeoff.badHours');
    return userError(err, t);
};
