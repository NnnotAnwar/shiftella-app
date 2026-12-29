import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { liveLocationId } from '@features/locations/liveLocation';
import { dropdownSide, DROPDOWN_SIDE_CLASS } from '@shared/utils/dropdownSide';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusIcon, FilePdfIcon, FileXlsIcon, DownloadSimpleIcon, CaretDownIcon, MapPinIcon, CalendarBlankIcon, TableIcon, EraserIcon, CopySimpleIcon, PaperPlaneTiltIcon, UsersThreeIcon, CoinsIcon, WarningIcon, FunnelSimpleIcon, XIcon } from '@phosphor-icons/react';

import { useAuthContext } from '@features/auth/AuthContext';
import { useShiftContext } from '@features/shifts/ShiftContext';
import { useTranslation, usePreferences } from '@shared/preferences/PreferencesContext';
import { BASE_LANGUAGE, INTL_LOCALE } from '@shared/i18n/translations';
import { Button } from '@shared/components/Button';
import { SearchInput } from '@shared/components/SearchInput';
import { RoleFilter, matchesRole } from '@features/roles/RoleFilter';
import { MonthPicker } from '@shared/components/MonthPicker';
import { Skeleton } from '@shared/components/Skeleton';
import { EmptyState } from '@shared/components/EmptyState';
import { NoLocationsHint } from '@features/locations/components/NoLocationsHint';
import { ConfirmDialog } from '@features/admin/components/Modal';
import { timesheetService } from '@features/timesheets/timesheetService';
import { formatTime } from '@shared/utils/date';
import type { ScheduledShift, TimeOff } from '@shared/types';
import { scheduleService, type PublishScope } from './scheduleService';
import { shiftConfirmationService } from './confirmation/shiftConfirmationService';
import { shiftConfirmationKeys } from './confirmation/shiftConfirmationKeys';
import { UserProfileModal } from '@features/profile/components/UserProfileModal';
import { ScheduledShiftEditor, type DayEditorResult, type EditorWarning } from './components/ScheduledShiftEditor';
import { MonthCalendar } from './components/MonthCalendar';
import { PublishBar } from './components/PublishBar';
import { RosterGrid, type RosterRow, type RowSum } from './components/RosterGrid';
import { useRotaCost } from './useRotaCost';
import { formatMoney, formatPlannedHours, locKey, overtimePremium } from './rotaCost';
import { MemberSearchAdd } from './components/MemberSearchAdd';
import { quickFillDays, planCopyMonth, planPatternReplace } from './scheduleLogic';
import { leaveLocksDay } from './timeOffShared';
import { MyTeam } from './components/MyTeam';
import { TimeOffCard } from './components/TimeOffCard';
import { toast } from '@shared/toast/toastStore';
import { exportSchedule, type ScheduleExportSection } from './exportSchedule';
import { PageHeader } from '@shared/components/PageHeader';
import { can } from '@shared/auth/permissions';
import { useDismissibleWarning } from '@shared/hooks/useDismissibleWarning';
import { useHolidays } from './holidays/useHolidays';
import { HolidayWarningDialog, HOLIDAY_WARNING_KEY } from './holidays/HolidayWarning';
import { useAvailability } from '@features/availability/useAvailability';
import { availabilityOn } from '@features/availability/availabilityLogic';
import { AvailabilityCard } from '@features/availability/AvailabilityCard';
import { useCoverage } from './coverage/useCoverage';
import { CoverageDialog } from './coverage/CoverageDialog';
import { useShiftConfirmations } from './confirmation/useShiftConfirmations';
import { UpcomingShifts } from './confirmation/UpcomingShifts';
import { useShiftTemplates } from './templates/useShiftTemplates';
import { OpenShiftsCard } from './openShifts/OpenShiftsCard';
import { SwapOffersCard } from './swaps/SwapOffersCard';
import { tplTime } from './templates/templateTime';
import { TemplateBrush } from './templates/TemplateBrush';
import { TemplatesDialog } from './templates/TemplatesDialog';
import { useLocationSettings } from '@features/locations/settings/useLocationSettings';
import { restIssuesFor, restIssuesWithin, type RestIssue } from './restRules';
import { isSerious, labourIssuesFor, lateDrafts, noticeShortfall, type LabourIssue } from './labourRules';
import { useLabourRules } from './useLabourRules';
import { openingHours, isOutsideHours, isHoursShift, fullDayShift, type OpeningHours } from '@features/locations/settings/openingHours';
import { buildShiftDates } from '@features/timesheets/shiftTimes';
import { useEntitlements, useUpgradeNudge } from '@features/billing/useBilling';
import { HelpLink } from '@features/help/HelpLink';
import { RotaReadChip } from './readLog/RotaReadChip';
import { RotaAckBanner } from './readLog/RotaAckBanner';
import { userError } from '@shared/utils/userError';
import { Collapse } from '@shared/motion/pieces';
import { useSlideOnChange } from '@shared/motion/hooks';

/**
 * --- SCHEDULE PAGE (rota) ---
 * A real month calendar per location: managers walk the location list and tap
 * a day to manage it (tick/untick members in the day editor); members get a
 * read-only calendar of their own shifts. Exports mirror the structure: a
 * printable PDF calendar page per location, or an Excel sheet per location.
 * Header controls (month picker + export dropdown) match the Overview page.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const monthKeyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
/** "Plan" opens on today in the current month (not the 1st, which is past), else on the 1st. */
const planStartDay = (month: string, now = new Date()) =>
    monthKeyOf(now) === month ? `${month}-${pad(now.getDate())}` : `${month}-01`;
const sameLocalDay = (iso: string, date: string) =>
    new Date(iso).toDateString() === new Date(`${date}T00:00`).toDateString();

export default function SchedulePage() {
    const { user } = useAuthContext();
    const { locations, isLoading: contextLoading } = useShiftContext();
    const t = useTranslation();
    const qc = useQueryClient();

    // Managers OBSERVE the team rota; admins PLAN it (see permissions.ts).
    const canObserve = can(user, 'rota.view');
    const canManage = can(user, 'rota.edit');
    // Plan gates (billing): Team+ templates/copy month, swaps, open shifts, exports; Business coverage + rest rules.
    const ent = useEntitlements();
    const nudge = useUpgradeNudge();

    // `?month=2027-01` (from the setup card on Home) opens that month; dropped once used.
    const [params, setParams] = useSearchParams();
    const [selectedMonth, setSelectedMonth] = useState(() => {
        const month = params.get('month') ?? '';
        return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : monthKeyOf(new Date());
    });
    useEffect(() => {
        if (!params.has('month')) return;
        const next = new URLSearchParams(params);
        next.delete('month');
        setParams(next, { replace: true });
    }, [params, setParams]);
    const monthRef = useRef<HTMLDivElement>(null);
    useSlideOnChange(monthRef, selectedMonth);
    const [activeTab, setActiveTab] = useState<'mine' | 'team'>(canObserve ? 'team' : 'mine');
    // Filter the location calendars down to just the caller's team.
    const [teamOnly, setTeamOnly] = useState(false);
    // Free-text person filter (narrows grid rows and calendar chips).
    const [personQuery, setPersonQuery] = useState('');
    // Organization-role filter ('' = everyone).
    const [roleFilter, setRoleFilter] = useState('');
    // Any of the three narrows the team view; the "nothing matches" states offer one tap back.
    const filterActive = teamOnly || !!roleFilter || !!personQuery.trim();
    const clearFilters = () => {
        setTeamOnly(false);
        setRoleFilter('');
        setPersonQuery('');
    };
    // Calendar (day-first) vs roster grid (people × days), persisted per device.
    const [viewMode, setViewMode] = useState<'calendar' | 'grid'>(
        () => (localStorage.getItem('schedule-view') === 'calendar' ? 'calendar' : 'grid'),
    );
    const switchView = (mode: 'calendar' | 'grid') => {
        setViewMode(mode);
        localStorage.setItem('schedule-view', mode);
    };
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [exportOpen, setExportOpen] = useState(false);
    const exportWrapRef = useRef<HTMLDivElement>(null);
    const [exportSide, setExportSide] = useState<'left' | 'right'>('right');
    // `seq` keys the day editor: every open is a fresh form, even the same day again.
    const [editing, setEditing] = useState<{ date: string; locationId: string | null; seq: number } | null>(null);
    const openSeq = useRef(0);
    // Member profile modal (opened by tapping a name in the roster grid).
    const [profileUserId, setProfileUserId] = useState<string | null>(null);
    // Destructive actions (remove member / clear location / clear month) confirm here.
    const [confirming, setConfirming] = useState<{ title: string; message: string; detail?: string; confirmLabel?: string; run: () => Promise<void> } | null>(null);
    // The labour-law summary list under the month total (tap the chip).
    const [labourOpen, setLabourOpen] = useState(false);

    const monthStart = useMemo(() => {
        const [y, m] = selectedMonth.split('-').map(Number);
        return new Date(y, m - 1, 1);
    }, [selectedMonth]);
    const monthEnd = useMemo(() => {
        const d = new Date(monthStart);
        d.setMonth(d.getMonth() + 1);
        return d;
    }, [monthStart]);

    const scheduleQ = useQuery({
        queryKey: ['schedule', selectedMonth],
        queryFn: () => scheduleService.getRange(monthStart.toISOString(), monthEnd.toISOString()),
        enabled: !!user,
    });

    const membersQ = useQuery({
        queryKey: ['schedule-members'],
        queryFn: () => timesheetService.getMembers(),
        enabled: canObserve,
    });

    // Who belongs to each location's rota (curated by managers).
    const rosterQ = useQuery({
        queryKey: ['location-roster'],
        queryFn: () => scheduleService.getRoster(),
        enabled: canObserve,
    });
    const rosterAddM = useMutation({
        mutationFn: ({ locationId, userId }: { locationId: string; userId: string }) =>
            scheduleService.addToRoster(user!.organization_id, user!.id, locationId, userId),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['location-roster'] }),
        onError: (err) => toast(userError(err, t), 'error'),
    });

    // Leave (vacation / sick / other) overlapping this month.
    const monthFrom = `${selectedMonth}-01`;
    const monthTo = useMemo(() => {
        const [y, m] = selectedMonth.split('-').map(Number);
        return `${selectedMonth}-${pad(new Date(y, m, 0).getDate())}`;
    }, [selectedMonth]);
    const timeOffQ = useQuery({
        queryKey: ['time-off', selectedMonth],
        queryFn: () => scheduleService.getTimeOff(monthFrom, monthTo),
        enabled: !!user,
    });
    const timeOff = useMemo(() => timeOffQ.data ?? [], [timeOffQ.data]);

    // --- v1.10 planning aids: holidays, availability, coverage, confirmations, templates ---
    const { language } = usePreferences();
    const { holidayName } = useHolidays(monthFrom, monthTo);
    const holidayFor = (date: string) => holidayName(date, BASE_LANGUAGE[language]);
    const holidayWarn = useDismissibleWarning(HOLIDAY_WARNING_KEY);
    const [holidayAsk, setHolidayAsk] = useState<{ date: string; name: string; run: () => void } | null>(null);
    const availability = useAvailability(user);
    const availabilityFor = (memberId: string, date: string) => availabilityOn(availability.org.data ?? [], memberId, date);
    const coverage = useCoverage(user);
    const dowOf = (date: string) => {
        const [y, m, d] = date.split('-').map(Number);
        return new Date(y, m - 1, d).getDay();
    };
    const requiredOn = (locId: string | null) => (date: string) => (locId && ent.can('coverage') ? coverage.requiredFor(locId, dowOf(date)) : 0);
    const [coverageFor, setCoverageFor] = useState<{ id: string; name: string } | null>(null);
    const [now] = useState(() => Date.now());
    const confirmations = useShiftConfirmations(user);
    const orgConfirmed = useMemo(
        () => new Set((confirmations.orgConfirmations.data ?? []).map((c) => c.scheduled_shift_id)),
        [confirmations.orgConfirmations.data],
    );
    const templates = useShiftTemplates(canManage && ent.can('templates') ? user : null);
    const templateList = useMemo(() => templates.list.data ?? [], [templates.list.data]);
    // Roster grid "brush": what a tap on an empty cell puts down (null = all day).
    const [brushId, setBrushId] = useState<string | null>(null);
    const brush = templateList.find((tpl) => tpl.id === brushId) ?? null;
    // Locations' opening hours. A location's "full day" (the letter in the grid)
    // means its opening hours when it has them — stored as real times — and an
    // all-day mark otherwise. Shifts planned outside the hours get flagged.
    const locSettings = useLocationSettings(user);
    const hoursOf = (locId: string | null): OpeningHours | null => {
        const ls = locId ? locSettings.byLocation.get(locId) : undefined;
        return openingHours(ls?.open_time, ls?.close_time);
    };
    /** A shift that reads as the location letter: all-day, or exactly the opening hours. */
    const isLetterShift = (sh: Pick<ScheduledShift, 'starts_at' | 'ends_at' | 'all_day' | 'location_id'>) =>
        sh.all_day || isHoursShift(sh.starts_at, sh.ends_at, sh.all_day, hoursOf(sh.location_id));
    const [managingTemplates, setManagingTemplates] = useState(false);


    /** Approved leave covering a local day, if any (shown in the grid and exports). */
    const leaveOn = (userId: string, date: string): TimeOff | undefined =>
        timeOff.find((e) => e.status === 'approved' && e.user_id === userId && e.starts_on <= date && date <= e.ends_on);
    /** Approved leave that takes the whole day off the rota — part-day leave and
     *  work elsewhere (business trip, home office) leave the day plannable. */
    const lockingLeaveOn = (userId: string, date: string): TimeOff | undefined =>
        timeOff.find((e) => e.status === 'approved' && e.user_id === userId && e.starts_on <= date && date <= e.ends_on && leaveLocksDay(e));

    // Managers (rank 20) plan only for members assigned to them (+ themselves);
    // admins (rank >= 30) plan for everyone.
    const plannableMembers = useMemo(() => {
        const all = membersQ.data ?? [];
        if (can(user, 'rota.edit')) return all;
        return all.filter((m) => m.manager_id === user?.id || m.id === user?.id);
    }, [membersQ.data, user]);

    const invalidate = () => qc.invalidateQueries({ queryKey: ['schedule'] });
    const applyDayM = useMutation({
        // The day editor's diff: create first, then update, then unassign — so a
        // rejected insert (overlap, RLS) leaves the day as it was instead of
        // losing the unticked rows. Re-timing someone is an update (one row per
        // member here), and busy members are locked, so the order can't collide.
        mutationFn: async (values: DayEditorResult) => {
            await scheduleService.createMany(user!.organization_id, user!.id, values.added, {
                location_id: values.location_id,
                note: values.note,
            });
            for (const u of values.updated) {
                await scheduleService.update(u.shift.id, {
                    user_id: u.shift.user_id,
                    location_id: u.shift.location_id,
                    starts_at: u.starts_at,
                    ends_at: u.ends_at,
                    all_day: u.all_day,
                    note: u.shift.note ?? null,
                });
            }
            await scheduleService.removeMany(values.removed_shift_ids);
        },
        // Refresh on failure too: an earlier step may already have landed.
        onSettled: invalidate,
    });

    const publishM = useMutation({
        // One location (the bar under its rota), or the whole month.
        mutationFn: (only: (PublishScope & { name: string }) | undefined) => scheduleService.publishMonth(monthStart.toISOString(), monthEnd.toISOString(), only),
        onSuccess: (_d, only) => {
            invalidate();
            toast(only ? t('schedule.publishedOneToast', { name: only.name }) : t('schedule.publishedToast'), 'success');
        },
        onError: (err) => toast(userError(err, t), 'error'),
    });

    // Quick roster-grid toggles (tap a cell): run the service call + refresh.
    const quickM = useMutation({
        mutationFn: (fn: () => Promise<void>) => fn(),
        // Refresh on failure too: a multi-step change may have partly landed.
        onSettled: invalidate,
        onError: (err) => toast(userError(err, t), 'error'),
    });

    const shifts = useMemo(() => scheduleQ.data ?? [], [scheduleQ.data]);
    // The warnings below are for whoever plans the rota: someone who only views it can't act on them.
    const restOn = ent.can('restRules') && canManage;
    const teamView = canObserve && activeTab === 'team';
    // Labour-law warnings (12 h shifts, DPP / DPČ hours, overtime, rota notice) — the
    // same Business feature as the rest rules; warnings only (./labourRules.ts).
    const labour = useLabourRules({ enabled: restOn && teamView, monthKey: selectedMonth, monthShifts: shifts, now });
    // Czech rest rules (11 h between shifts, days in a row) across every
    // location — warnings for the planner, never blocks. They look at the wider
    // labour window (the weeks around the month + the rest of the year) so a
    // short rest or a streak across the month boundary is caught, but only
    // issues touching this month's shifts are shown.
    const restWindow = labour.on ? labour.shifts : shifts;
    const rest = useMemo(
        () => (restOn ? restIssuesWithin(restWindow, new Set(shifts.map((s) => s.id))) : new Map<string, RestIssue[]>()),
        [restWindow, shifts, restOn],
    );
    const restText = (i: RestIssue) => (i.kind === 'short-rest' ? t('rest.short', { h: i.hours }) : t('rest.streak', { n: i.day }));
    // All drafts, whatever the filters show: publishing sends every one of them.
    const drafts = useMemo(() => {
        const byLocation = new Map<string | null, number>();
        for (const s of shifts) if (!s.published) byLocation.set(s.location_id ?? null, (byLocation.get(s.location_id ?? null) ?? 0) + 1);
        return { byLocation, total: [...byLocation.values()].reduce((a, b) => a + b, 0) };
    }, [shifts]);

    // "My team only" + free-text person filter narrow what the calendars show.
    const visibleShifts = useMemo(() => {
        let list = shifts;
        if (teamOnly) {
            const mine = new Set((membersQ.data ?? []).filter((m) => m.manager_id === user?.id).map((m) => m.id));
            if (user) mine.add(user.id);
            list = list.filter((s) => mine.has(s.user_id));
        }
        if (roleFilter) {
            const byId = new Map((membersQ.data ?? []).map((m) => [m.id, m]));
            list = list.filter((s) => matchesRole(byId.get(s.user_id), roleFilter));
        }
        const q = personQuery.trim().toLowerCase();
        if (q) {
            list = list.filter((s) => {
                const full = `${s.profiles?.first_name ?? ''} ${s.profiles?.last_name ?? ''} ${s.profiles?.username ?? ''}`.toLowerCase();
                return full.includes(q);
            });
        }
        return list;
    }, [shifts, teamOnly, personQuery, roleFilter, membersQ.data, user]);

    // Rota cost: planned hours + overtime for planners, money only for wage readers.
    const rc = useRotaCost({ user, enabled: teamView && (canManage || can(user, 'wages.edit')), monthKey: selectedMonth, shifts: visibleShifts });

    // Team view: one calendar section per active location (keep archived ones
    // that still hold shifts this month), plus a "no location" bucket.
    const sections = useMemo(() => {
        if (!teamView) return [];
        const withShifts = new Set(visibleShifts.map((s) => s.location_id));
        const visible = locations
            .filter((l) => !l.archived_at || withShifts.has(l.id))
            .sort((a, b) => a.name.localeCompare(b.name));
        const list = visible.map((l) => ({
            id: l.id as string | null,
            name: l.name,
            code: l.code ?? null,
            items: visibleShifts.filter((s) => s.location_id === l.id),
        }));
        const unassigned = visibleShifts.filter((s) => !s.location_id);
        if (unassigned.length > 0) list.push({ id: null, name: t('schedule.noLocation'), code: null, items: unassigned });
        return list;
    }, [teamView, locations, visibleShifts, t]);

    if (!user) return null;

    const myShifts = shifts.filter((s) => s.user_id === user.id);
    const locationName = (id: string | null) => (id ? locations.find((l) => l.id === id)?.name ?? '—' : t('schedule.noLocation'));
    const memberShort = (s: ScheduledShift) => {
        const first = s.profiles?.first_name;
        const last = s.profiles?.last_name;
        if (first) return last ? `${first} ${last[0]}.` : first;
        return s.profiles?.username ?? '—';
    };
    const memberFull = (s: ScheduledShift) =>
        `${s.profiles?.first_name ?? ''} ${s.profiles?.last_name ?? ''}`.trim() || s.profiles?.username || '—';

    // --- Rota cost labels ---
    const hrs = (h: number) => formatPlannedHours(h, language);
    const money = (byCurrency: Record<string, number>) => (rc.showMoney ? formatMoney(byCurrency, language) : '');
    const memberName = (id: string) => {
        const m = (membersQ.data ?? []).find((x) => x.id === id);
        return m ? [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username : '—';
    };
    const overtimeText = (userId: string): string | undefined => {
        const ot = rc.overtime.get(userId);
        if (!ot) return undefined;
        const lines = [
            t('cost.overtime', { hours: hrs(ot.hours) }),
            ...ot.weeks.map((w) => t('cost.overtimeWeek', { week: String(Number(w.week.slice(-2))), planned: hrs(w.planned), limit: hrs(w.limit) })),
        ];
        const rate = rc.rateOf(userId);
        if (rc.showMoney && rate) lines.push(t('cost.premium', { amount: formatMoney({ [rate.currency]: overtimePremium(ot.hours, rate) }, language) }));
        return lines.join('\n');
    };
    // --- Labour-law warnings (text) ---
    const daysText = (n: number) => t(n >= 2 && n <= 4 ? 'labour.daysFew' : 'labour.days', { n });
    const labourText = (i: LabourIssue): string => {
        switch (i.kind) {
            case 'long-shift':
                return t('labour.longShift', { hours: hrs(i.hours) });
            case 'dpp-near':
                return t('labour.dppNear', { total: hrs(i.total) });
            case 'dpp-over':
                return t('labour.dppOver', { over: hrs(i.over) });
            case 'dpp-crossed':
                return t('labour.dppCrossed', { total: hrs(i.total) });
            case 'dpc-average':
                return t('labour.dpcAverage', { hours: hrs(i.average) });
            case 'overtime-week':
                return t('labour.overtimeWeek', { hours: hrs(i.overtime), week: String(Number(i.week.slice(-2))) });
            case 'overtime-year':
                return t('labour.overtimeYear', { hours: hrs(i.total) });
        }
    };
    const shiftLabour = (sh: ScheduledShift) => labour.result.byShift.get(sh.id) ?? [];
    const labourFor = (memberId: string) => {
        const list = labour.result.byPerson.get(memberId);
        return list?.length ? { lines: list.map(labourText), serious: list.some(isSerious) } : undefined;
    };
    /** Rest rules + labour law for a shift the day editor is about to save. */
    const editorWarnings = (memberId: string, candidate: { starts_at: string; ends_at: string; all_day: boolean }, replacing?: string): EditorWarning[] => {
        if (!restOn) return [];
        const rested = restIssuesFor({ user_id: memberId, ...candidate }, restWindow.filter((s) => s.id !== replacing)).map((i) => ({ text: restText(i), serious: true }));
        const law = labour.on
            ? labourIssuesFor({ user_id: memberId, ...candidate }, labour.shifts.filter((s) => s.id !== replacing), labour.ctx).map((i) => ({ text: labourText(i), serious: isSerious(i) }))
            : [];
        return [...rested, ...law];
    };
    /** § 84 / § 74(2): changing or removing a PUBLISHED shift inside its notice period (drafts don't count). */
    const editorNotice = (sh: ScheduledShift, next: { starts_at: string } | null): string | undefined => {
        if (!labour.on || !sh.published) return undefined;
        const type = labour.ctx.contractOf(sh.user_id);
        const days = noticeShortfall(sh.starts_at, now, type, labour.konto) ?? (next ? noticeShortfall(next.starts_at, now, type, labour.konto) : null);
        return days === null ? undefined : t('labour.noticeEdit', { days: daysText(days), type: t(`contract.short.${type}`) });
    };
    /** Publish the month's drafts (or one location's) — first a non-blocking warning when some start inside their notice period. */
    const publish = (only?: PublishScope & { name: string }) => {
        const going = shifts.filter((s) => !s.published && (!only || (s.location_id ?? null) === only.locationId));
        const late = labour.on ? lateDrafts(going, Date.now(), labour.ctx.contractOf, labour.konto) : [];
        if (late.length === 0) return publishM.mutate(only);
        setConfirming({
            title: t('labour.publishTitle'),
            message: t('labour.publishLate', { count: late.reduce((sum, l) => sum + l.count, 0) }),
            detail: late.map((l) => t('labour.publishLine', { name: memberName(l.user_id), count: l.count, days: daysText(l.days) })).join(' · '),
            confirmLabel: t('labour.publishAnyway'),
            run: () => publishM.mutateAsync(only).then(() => undefined),
        });
    };

    const sumFor = (locId: string | null, items: ScheduledShift[]) => (memberId: string): RowSum | undefined => {
        const line = rc.cost.byRow.get(`${locKey(locId)}|${memberId}`);
        if (!line) return undefined;
        const count = items.filter((s) => s.user_id === memberId).length;
        return {
            hours: hrs(line.hours),
            cost: money(line.cost) || undefined,
            title: [t('cost.shifts', { count }), line.draftHours > 0 ? t('cost.draftHours', { hours: hrs(line.draftHours) }) : ''].filter(Boolean).join('\n'),
        };
    };
    const visibleIds = new Set(visibleShifts.map((s) => s.user_id));
    const overtimeIds = [...rc.overtime.keys()].filter((id) => visibleIds.has(id));
    const overtimeExtra = (() => {
        const byCurrency: Record<string, number> = {};
        for (const id of overtimeIds) {
            const rate = rc.rateOf(id);
            if (rate) byCurrency[rate.currency] = (byCurrency[rate.currency] ?? 0) + overtimePremium(rc.overtime.get(id)!.hours, rate);
        }
        return money(byCurrency);
    })();

    const periodLabel = monthStart.toLocaleDateString(INTL_LOCALE[language], { month: 'long', year: 'numeric' });

    // Labour-law summary for the people on screen: row notes, 12 h+ shifts and rest-rule breaches.
    const labourItems = (() => {
        if (!labour.on) return [];
        const items: { key: string; who: string; text: string; serious: boolean }[] = [];
        for (const [uid, list] of labour.result.byPerson) {
            if (!visibleIds.has(uid)) continue;
            for (const i of list) items.push({ key: `${uid}|${i.kind}|${i.kind === 'overtime-week' ? i.week : ''}`, who: memberName(uid), text: labourText(i), serious: isSerious(i) });
        }
        for (const s of visibleShifts) {
            const who = `${memberFull(s)} · ${new Date(s.starts_at).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'numeric' })}`;
            for (const i of shiftLabour(s)) if (i.kind === 'long-shift') items.push({ key: `${s.id}|${i.kind}`, who, text: labourText(i), serious: true });
            for (const i of rest.get(s.id) ?? []) items.push({ key: `${s.id}|${i.kind}`, who, text: restText(i), serious: true });
        }
        return items.sort((a, b) => Number(b.serious) - Number(a.serious));
    })();
    // One entry per person (or person + day), so the list stays short on a phone.
    const labourGroups = (() => {
        const groups = new Map<string, typeof labourItems>();
        for (const i of labourItems) groups.set(i.who, [...(groups.get(i.who) ?? []), i]);
        return [...groups].map(([who, items]) => ({ who, items }));
    })();

    const toggleSection = (key: string) =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    /** Open the day editor for a location section: current assignments +
     *  "busy elsewhere" hints for everyone scheduled at other locations. */
    /** What a day+location already holds. The editor calls this LIVE whenever
     *  its date or location changes, so ticks/busy always match the edited day. */
    const dayContext = (date: string, locId: string | null) => {
        const existing = shifts.filter((s) => s.location_id === locId && sameLocalDay(s.starts_at, date));
        // Anyone with a same-day assignment that this dialog does NOT manage
        // (other locations, or rows hidden by the team filter) is locked as
        // busy — a tick can then never double-book.
        const managedIds = new Set(existing.map((e) => e.id));
        const busy = new Map<string, string>();
        for (const s of shifts) {
            if (managedIds.has(s.id) || !sameLocalDay(s.starts_at, date)) continue;
            const when = s.all_day ? t('schedule.allDay') : `${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`;
            busy.set(s.user_id, `${locationName(s.location_id)} · ${when}`);
        }
        // Approved leave locks the member for the day too — except part-day leave
        // and work elsewhere (business trip, home office).
        for (const e of timeOff) {
            if (e.status !== 'approved' || busy.has(e.user_id) || !leaveLocksDay(e)) continue;
            if (e.starts_on <= date && date <= e.ends_on) {
                busy.set(e.user_id, t(`timeoff.${e.kind}` as 'timeoff.vacation'));
            }
        }
        return { existing, busy };
    };

    const openDay = (date: string, locId: string | null) => setEditing({ date, locationId: locId, seq: ++openSeq.current });

    /** Roster-grid rows for a location: its curated roster plus anyone already
     *  scheduled there this month. Roster members are removable; people who
     *  only appear via shifts are not (their assignments keep them visible). */
    const rowsFor = (locId: string | null, items: ScheduledShift[]): RosterRow[] => {
        const plannableIds = new Set(plannableMembers.map((m) => m.id));
        const rosterIds = locId ? (rosterQ.data?.get(locId) ?? new Set<string>()) : new Set<string>();
        const all = membersQ.data ?? [];
        const nameOf = (id: string) => {
            const m = all.find((x) => x.id === id);
            return m ? [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username : '—';
        };
        const rows: RosterRow[] = [...rosterIds].map((id) => ({
            id,
            name: nameOf(id),
            editable: plannableIds.has(id),
            removable: plannableIds.has(id),
        }));
        for (const s of items) {
            if (!rows.some((r) => r.id === s.user_id)) {
                // Present via shifts only — removing them deletes those shifts too.
                rows.push({ id: s.user_id, name: memberFull(s), editable: plannableIds.has(s.user_id), removable: plannableIds.has(s.user_id) });
            }
        }
        const q = personQuery.trim().toLowerCase();
        const byId = roleFilter ? new Map((membersQ.data ?? []).map((m) => [m.id, m])) : null;
        const filtered = rows.filter(
            (r) => (!q || r.name.toLowerCase().includes(q)) && (!byId || matchesRole(byId.get(r.id), roleFilter)),
        );
        return filtered.sort((a, b) => a.name.localeCompare(b.name));
    };

    /** Tap a roster cell: toggle an all-day assignment for that member+day at
     *  this location; if they're busy elsewhere that day, explain via a toast. */
    const cellTap = (locId: string | null) => (memberId: string, date: string) => {
        const leave = lockingLeaveOn(memberId, date);
        if (leave) {
            toast(t('schedule.busyAt', { where: t(`timeoff.${leave.kind}` as 'timeoff.vacation') }), 'info');
            return;
        }
        const sameDay = shifts.filter((s) => s.user_id === memberId && sameLocalDay(s.starts_at, date));
        const here = sameDay.filter((s) => s.location_id === locId);
        // Tapping an existing shift removes it at once — Undo in the toast puts it
        // back as it was (its note, and published or still a draft).
        if (here.length > 0) {
            if (quickM.isPending) return; // a double tap would remove it twice and lose the Undo toast
            quickM.mutate(() => scheduleService.removeMany(here.map((s) => s.id)), {
                onSuccess: () =>
                    toast(t('schedule.shiftRemoved'), 'success', {
                        action: {
                            label: t('common.undo'),
                            onClick: () =>
                                quickM.mutate(async () => {
                                    await scheduleService.createMany(
                                        user.organization_id,
                                        user.id,
                                        here.map((s) => ({
                                            id: s.id,
                                            user_id: s.user_id,
                                            starts_at: s.starts_at,
                                            ends_at: s.ends_at,
                                            all_day: s.all_day,
                                            note: s.note ?? null,
                                            published: !!s.published,
                                        })),
                                        { location_id: locId },
                                    );
                                    // …and the employee's confirmation, if they had confirmed it.
                                    const back = await shiftConfirmationService.restoreAfterUndo(here.filter((s) => s.published).map((s) => s.id)).catch(() => 0);
                                    if (back > 0) qc.invalidateQueries({ queryKey: shiftConfirmationKeys.org(user.organization_id) });
                                }),
                        },
                    }),
            });
            return;
        }
        if (sameDay.length > 0) {
            const s = sameDay[0];
            const when = s.all_day ? t('schedule.allDay') : `${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`;
            toast(t('schedule.busyAt', { where: `${locationName(s.location_id)} · ${when}` }), 'info');
            return;
        }
        // An empty cell gets whatever the brush holds: a template's times, or the
        // location's full day (its opening hours, or all day when it has none).
        const row = brush
            ? (() => {
                  const { startDate, endDate } = buildShiftDates(date, tplTime(brush.start_time), tplTime(brush.end_time));
                  return { user_id: memberId, starts_at: startDate.toISOString(), ends_at: endDate.toISOString(), all_day: false };
              })()
            : { user_id: memberId, ...fullDayShift(date, hoursOf(locId)) };
        const run = () =>
            quickM.mutate(() => scheduleService.createMany(user.organization_id, user.id, [row], { location_id: locId, note: null }));
        // Planning onto a public holiday asks once first (silenceable per device).
        const holiday = holidayFor(date);
        if (holiday && !holidayWarn.dismissed) setHolidayAsk({ date, name: holiday, run });
        else run();
    };

    /** Restaurant-style month fill: weeks alternate SHORT (Wed+Thu) and LONG
     *  (Mon, Tue, Fri–Sun). Picking a pattern REPLACES the member's previous
     *  all-day fills at this location (so short → long swaps cleanly instead
     *  of stacking into a 30-day streak); 'clear' wipes their month here.
     *  Timed shifts and days busy elsewhere are left alone / skipped. */
    const quickFill = (locId: string | null) => (memberId: string, action: 'short' | 'long' | 'clear') => {
        const mineHere = shifts.filter((s) => s.user_id === memberId && s.location_id === locId);

        if (action === 'clear') {
            if (mineHere.length === 0) {
                toast(t('schedule.nothingToFill'), 'info');
                return;
            }
            quickM.mutate(() => scheduleService.removeMany(mineHere.map((s) => s.id)));
            return;
        }

        // Replace previous full-day fills (letters); keep hand-set timed shifts.
        const oldFills = mineHere.filter(isLetterShift);
        // Days that stay blocked: their timed shifts here + anything elsewhere.
        const blocked = new Set(
            shifts
                .filter((s) => s.user_id === memberId && (s.location_id !== locId || !isLetterShift(s)))
                .map((s) => {
                    const d = new Date(s.starts_at);
                    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                }),
        );

        const rows: Array<{ user_id: string; starts_at: string; ends_at: string; all_day: boolean }> = [];
        for (const day of quickFillDays(selectedMonth, action)) {
            const dateKey = `${selectedMonth}-${pad(day)}`;
            if (blocked.has(dateKey) || lockingLeaveOn(memberId, dateKey)) continue;
            rows.push({ user_id: memberId, ...fullDayShift(dateKey, hoursOf(locId)) });
        }
        // Keep identical days, re-time reused ones, insert the rest — and only
        // then remove what the new pattern dropped, so a rejected insert never
        // loses the old pattern.
        const plan = planPatternReplace(oldFills, rows);
        if (plan.insert.length === 0 && plan.update.length === 0 && plan.remove.length === 0) {
            toast(t('schedule.nothingToFill'), 'info');
            return;
        }
        quickM.mutate(async () => {
            await scheduleService.createMany(user.organization_id, user.id, plan.insert, { location_id: locId, note: null });
            for (const { shift, row } of plan.update) {
                await scheduleService.update(shift.id, { ...row, location_id: shift.location_id, note: shift.note ?? null });
            }
            await scheduleService.removeMany(plan.remove);
        });
    };

    /** × on a roster row: confirm, then remove the member from this location —
     *  their roster entry AND their planned shifts here this month. */
    const removeMember = (locId: string | null, items: ScheduledShift[]) => (memberId: string) => {
        const name = (membersQ.data ?? []).find((m) => m.id === memberId);
        const display = name ? [name.first_name, name.last_name].filter(Boolean).join(' ') || name.username : '—';
        const ids = items.filter((s) => s.user_id === memberId).map((s) => s.id);
        setConfirming({
            title: t('schedule.removeTitle'),
            message: t('schedule.removeFromLocation', { name: display, month: periodLabel }),
            run: async () => {
                if (locId) await scheduleService.removeFromRoster(locId, memberId);
                await scheduleService.removeMany(ids);
                invalidate();
                qc.invalidateQueries({ queryKey: ['location-roster'] });
            },
        });
    };

    /** Eraser on a section header: clear every (plannable) shift there this month. */
    const clearLocation = (name: string, items: ScheduledShift[]) => {
        const plannableIds = new Set(plannableMembers.map((m) => m.id));
        const ids = items.filter((s) => plannableIds.has(s.user_id)).map((s) => s.id);
        setConfirming({
            title: t('schedule.clearLocation'),
            message: t('schedule.confirmClearLocation', { name, month: periodLabel }),
            run: async () => {
                await scheduleService.removeMany(ids);
                invalidate();
            },
        });
    };

    /** Copy last month's rota into this one, matching by (week index, weekday)
     *  so Mon-shifts land on Mondays — one copy per shift, so split days copy
     *  whole. Days already planned for that member, or on leave that locks the
     *  day, are skipped; timed shifts keep their time of day and duration.
     *  Everything goes in ONE insert (all or nothing), and shifts an earlier
     *  copy already created are skipped, so trying again is always safe. */
    const copyLastMonth = () => {
        if (!ent.can('templates')) return nudge('templates');
        const [y, m] = selectedMonth.split('-').map(Number);
        const prevStart = new Date(y, m - 2, 1);
        const prevEnd = new Date(y, m - 1, 1);
        const prevLabel = prevStart.toLocaleDateString(INTL_LOCALE[language], { month: 'long', year: 'numeric' });
        setConfirming({
            title: t('schedule.copyLast'),
            message: t('schedule.confirmCopyLast', { from: prevLabel, to: periodLabel }),
            run: async () => {
                try {
                    // Fresh reads: the cached month may be behind (e.g. a retry after an error).
                    const [prev, existing] = await Promise.all([
                        scheduleService.getRange(prevStart.toISOString(), prevEnd.toISOString()),
                        scheduleService.getRange(monthStart.toISOString(), monthEnd.toISOString()),
                    ]);
                    const plannableIds = new Set(plannableMembers.map((mm) => mm.id));
                    const rows = planCopyMonth({
                        monthKey: selectedMonth,
                        // Not onto a location archived since: nobody can clock in there.
                        source: prev.filter((s) => !s.location_id || liveLocationId(s.location_id, locations)),
                        existing,
                        others: prev,
                        canPlan: (id) => plannableIds.has(id),
                        dayLocked: (id, dateKey) => !!lockingLeaveOn(id, dateKey),
                    });
                    await scheduleService.createMany(user.organization_id, user.id, rows, { location_id: null, note: null });
                } catch (err) {
                    const msg = err instanceof Error ? err.message : '';
                    throw new Error(msg === 'SCHEDULE_OVERLAP' ? t('schedule.copyOverlap') : msg || t('common.actionFailedRetry'));
                } finally {
                    invalidate();
                }
            },
        });
    };

    /** Clear the whole month across all locations (plannable members only). */
    const clearAll = () => {
        const plannableIds = new Set(plannableMembers.map((m) => m.id));
        const ids = shifts.filter((s) => plannableIds.has(s.user_id)).map((s) => s.id);
        setConfirming({
            title: t('schedule.clearAll'),
            message: t('schedule.confirmClearAll', { month: periodLabel }),
            run: async () => {
                await scheduleService.removeMany(ids);
                invalidate();
            },
        });
    };

    const doExport = async (format: 'pdf' | 'excel') => {
        setExportOpen(false);
        const exportSections: ScheduleExportSection[] = teamView
            ? sections.map((sec) => ({ name: sec.name, shifts: sec.items, label: memberFull }))
            : [{ name: t('schedule.exportTitleMine'), shifts: myShifts, label: (s) => locationName(s.location_id) }];
        // Roster-grid view on screen → export the same people × days matrix.
        const gridSections = teamView && viewMode === 'grid'
            ? sections.map((sec) => ({
                  name: sec.name,
                  code: sec.code,
                  rows: rowsFor(sec.id, sec.items),
                  shifts: sec.items,
                  leaveFor: (memberId: string, date: string) => {
                      const e = leaveOn(memberId, date);
                      return e ? t(`timeoff.short_${e.kind}` as 'timeoff.short_vacation') : undefined;
                  },
                  isLetter: isLetterShift,
              }))
            : undefined;
        await exportSchedule(format, {
            monthKey: selectedMonth,
            periodLabel,
            sections: exportSections,
            gridSections,
            labels: {
                title: teamView ? t('schedule.exportTitleTeam') : t('schedule.exportTitleMine'),
                period: t('export.period'),
                generatedOn: t('export.generatedOn'),
                colDate: t('schedule.colDate'),
                colDay: t('schedule.colDay'),
                colMember: teamView ? t('schedule.colMember') : t('schedule.colLocation'),
                colStart: t('schedule.colStart'),
                colEnd: t('schedule.colEnd'),
                colNote: t('schedule.colNote'),
                draftLegend: t('schedule.exportDraftLegend'),
            },
        });
    };

    const hasAnything = teamView ? shifts.length > 0 : myShifts.length > 0;
    const cardClass = 'glass rounded-2xl overflow-hidden';

    return (
        <div className="space-y-4 px-1 pb-10">
            {/* HEADER — controls mirror the Overview page (export dropdown + month picker). */}
            <PageHeader
                eyebrow={canObserve ? t('schedule.roster') : t('schedule.mine')}
                title={t('nav.schedule')}
                help={<HelpLink article={canManage ? 'rota-plan' : 'my-schedule'} />}
                actions={
                    <>
                        {teamView && <RotaReadChip monthKey={selectedMonth} shifts={shifts} />}
                        <div className="flex items-center gap-2 shrink-0">
                            <div className="relative" ref={exportWrapRef}>
                                <button
                                    onClick={() => (ent.can('exports') ? (setExportSide(dropdownSide(exportWrapRef.current, 176)), setExportOpen((v) => !v)) : nudge('exports'))}
                                    disabled={!hasAnything}
                                    className="glass flex items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all disabled:opacity-40"
                                    title={t('overview.export')}
                                >
                                    <DownloadSimpleIcon weight="bold" className="w-4 h-4" />
                                </button>
                                <AnimatePresence>
                                    {exportOpen && (
                                        <>
                                            <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
                                            <motion.div
                                                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                                animate={{ opacity: 1, y: 4, scale: 1 }}
                                                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                                className={`glass glass-menu absolute ${DROPDOWN_SIDE_CLASS[exportSide]} top-full z-50 w-44 rounded-2xl p-1.5 overflow-hidden`}
                                            >
                                                {([
                                                    { fmt: 'pdf' as const, label: 'PDF', Icon: FilePdfIcon },
                                                    { fmt: 'excel' as const, label: 'Excel', Icon: FileXlsIcon },
                                                ]).map(({ fmt, label, Icon }) => (
                                                    <button
                                                        key={fmt}
                                                        onClick={() => doExport(fmt)}
                                                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-small text-gray-700 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-white/5 transition-colors"
                                                    >
                                                        <Icon weight="bold" className="w-4 h-4 text-emerald-500" />
                                                        {label}
                                                    </button>
                                                ))}
                                            </motion.div>
                                        </>
                                    )}
                                </AnimatePresence>
                            </div>
                            <MonthPicker value={selectedMonth} onChange={(v) => setSelectedMonth(v ?? monthKeyOf(new Date()))} />
                        </div>
                    </>
                }
            />

            {/* Tabs (managers observe, admins also plan) + quick add */}
            {canObserve && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <div className="segmented">
                            {(['team', 'mine'] as const).map((tab) => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setActiveTab(tab)}
                                    className={`rounded-[9px] px-2.5 py-1 text-meta font-semibold transition-colors ${
                                        activeTab === tab
                                            ? 'segment-active text-ink dark:text-white'
                                            : 'text-ink-soft dark:text-slate-400 hover:text-ink dark:hover:text-white'
                                    }`}
                                >
                                    {tab === 'team' ? t('schedule.tabTeam') : t('schedule.tabMine')}
                                </button>
                            ))}
                        </div>
                        {teamView && (
                            <div className="segmented">
                                {([
                                    { mode: 'grid' as const, Icon: TableIcon, label: t('schedule.viewGrid') },
                                    { mode: 'calendar' as const, Icon: CalendarBlankIcon, label: t('schedule.viewCalendar') },
                                ]).map(({ mode, Icon, label }) => (
                                    <button
                                        key={mode}
                                        type="button"
                                        onClick={() => switchView(mode)}
                                        aria-pressed={viewMode === mode}
                                        aria-label={label}
                                        title={label}
                                        className={`rounded-[9px] px-2 py-1 transition-colors ${
                                            viewMode === mode
                                                ? 'segment-active text-emerald-600 dark:text-emerald-300'
                                                : 'text-ink-soft dark:text-slate-400 hover:text-ink dark:hover:text-white'
                                        }`}
                                    >
                                        <Icon weight="bold" className="w-4 h-4" />
                                    </button>
                                ))}
                            </div>
                        )}
                        {teamView && (
                            <button
                                type="button"
                                onClick={() => setTeamOnly((v) => !v)}
                                aria-pressed={teamOnly}
                                className={`rounded-xl px-2.5 py-1.5 text-meta font-semibold border transition-colors ${
                                    teamOnly
                                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-white/60 dark:bg-white/5 border-ink/10 dark:border-white/10 text-ink-soft dark:text-slate-400 hover:text-ink dark:hover:text-white'
                                }`}
                            >
                                {t('schedule.teamOnly')}
                            </button>
                        )}
                        {teamView && user && (
                            <RoleFilter
                                organizationId={user.organization_id}
                                value={roleFilter}
                                onChange={setRoleFilter}
                                className="min-w-36 sm:w-44"
                            />
                        )}
                        {teamView && (
                            <SearchInput
                                value={personQuery}
                                onChange={setPersonQuery}
                                placeholder={t('schedule.findPerson')}
                                className="flex-1 min-w-36 sm:flex-none sm:w-44 order-last sm:order-0"
                            />
                        )}
                    </div>
                    {teamView && canManage && (
                        <div className="flex flex-wrap items-center gap-2">
                            {drafts.total > 0 && (
                                <Button size="sm" icon={PaperPlaneTiltIcon} loading={publishM.isPending && !publishM.variables} disabled={publishM.isPending} onClick={() => publish()}>
                                    {t(drafts.byLocation.size > 1 ? 'schedule.publishAll' : 'schedule.publish', { count: drafts.total })}
                                </Button>
                            )}
                            {/* Copy / clear are icon-only on phones so the four actions fit one row
                                instead of stacking into a wall of buttons above the rota. */}
                            <Button size="sm" variant="secondary" icon={CopySimpleIcon} onClick={copyLastMonth} aria-label={t('schedule.copyLast')} title={t('schedule.copyLast')} className="max-sm:w-9 max-sm:px-0">
                                <span className="hidden sm:inline">{t('schedule.copyLast')}</span>
                            </Button>
                            {shifts.length > 0 && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    icon={EraserIcon}
                                    onClick={clearAll}
                                    aria-label={t('schedule.clearAll')}
                                    title={t('schedule.clearAll')}
                                    className="text-red-600 dark:text-red-400 max-sm:w-9 max-sm:px-0"
                                >
                                    <span className="hidden sm:inline">{t('schedule.clearAll')}</span>
                                </Button>
                            )}
                            <Button
                                size="sm"
                                icon={PlusIcon}
                                onClick={() => openDay(planStartDay(selectedMonth), sections[0]?.id ?? null)}
                            >
                                {t('schedule.add')}
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {/* Confirm reading the published rota (§ 84 ZP proof) — member's own view. */}
            {!teamView && <RotaAckBanner className="" />}

            {/* MY TEAM — self-service: take free members / release your own. */}
            {teamView && canManage && user && (
                <MyTeam members={membersQ.data ?? []} userId={user.id} userRank={user.role.rank ?? 0} />
            )}

            {/* TIME OFF — approvals (managers) / own requests (members). */}
            {user && (
                <TimeOffCard
                    entries={timeOff}
                    members={plannableMembers}
                    selfId={user.id}
                    orgId={user.organization_id}
                    managerMode={teamView && canManage}
                />
            )}

            {/* OPEN SHIFTS — post (managers) / claim (members). */}
            {user && ent.can('openShifts') && <OpenShiftsCard user={user} locations={locations} canManage={teamView && canManage} />}
            {/* SWAPS — shifts colleagues offered (take one) + ones you took, awaiting approval. */}
            {user && ent.can('swaps') && <SwapOffersCard user={user} locationName={locationName} />}

            {scheduleQ.isLoading ? (
                <div className="space-y-3" aria-hidden>
                    {[0, 1].map((i) => (
                        <Skeleton key={i} className="h-56 rounded-3xl" />
                    ))}
                </div>
            ) : teamView ? (
                <div ref={monthRef} className="space-y-3">
                    {viewMode === 'grid' && canManage && ent.can('templates') && (
                        <TemplateBrush
                            templates={templateList}
                            value={brush?.id ?? null}
                            onChange={setBrushId}
                            onManage={() => setManagingTemplates(true)}
                        />
                    )}
                    {/* Month total — one muted line; money only for wage readers. */}
                    {rc.enabled && rc.cost.total.hours > 0 && (
                        <p title={t('cost.hint')} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-caption text-gray-500 dark:text-gray-400 tabular-nums">
                            <CoinsIcon weight="bold" className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span className="font-semibold text-gray-700 dark:text-gray-200">
                                {t('cost.planned')}: {hrs(rc.cost.total.hours)}
                                {money(rc.cost.total.cost) && ` · ${money(rc.cost.total.cost)}`}
                            </span>
                            {rc.cost.total.draftHours > 0 && (
                                <span className="rounded-full bg-gray-500/10 px-1.5 leading-4">
                                    {t('cost.drafts', { amount: money(rc.cost.total.draftCost) || hrs(rc.cost.total.draftHours) })}
                                </span>
                            )}
                            {overtimeIds.length > 0 && (
                                <span
                                    title={overtimeIds.map((id) => `${memberName(id)}: ${t('cost.overtime', { hours: hrs(rc.overtime.get(id)!.hours) })}`).join('\n')}
                                    className="rounded-full bg-amber-500/12 px-1.5 leading-4 text-amber-700 dark:text-amber-300"
                                >
                                    {t('cost.overtimePeople', { count: overtimeIds.length })}
                                    {overtimeExtra && ` · +${overtimeExtra}`}
                                </span>
                            )}
                            {rc.showMoney && rc.cost.total.unpriced.size > 0 && (
                                <span title={[...rc.cost.total.unpriced].map(memberName).join('\n')}>{t('cost.unpriced', { count: rc.cost.total.unpriced.size })}</span>
                            )}
                        </p>
                    )}
                    {/* Labour-law summary — one chip; tap for the list (full text, also on phones). */}
                    {labourItems.length > 0 && (
                        <div className="px-1">
                            <button
                                type="button"
                                onClick={() => setLabourOpen((v) => !v)}
                                aria-expanded={labourOpen}
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-semibold tabular-nums transition-colors ${
                                    labourItems.some((i) => i.serious)
                                        ? 'bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300'
                                        : 'bg-amber-500/12 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                                }`}
                            >
                                <WarningIcon weight="fill" className="size-3.5 shrink-0" />
                                {t('labour.summary', { count: labourItems.length })}
                                <CaretDownIcon weight="bold" className={`size-3 shrink-0 transition-transform ${labourOpen ? 'rotate-180' : ''}`} />
                            </button>
                            <Collapse open={labourOpen}>
                                <div className={`${cardClass} mt-1.5`}>
                                    <ul className="divide-y divide-ink/5 dark:divide-white/5">
                                        {labourGroups.map((g) => (
                                            <li key={g.who} className="px-3 py-1.5 text-caption">
                                                <p className="font-semibold text-ink dark:text-white break-words">{g.who}</p>
                                                {g.items.map((i) => (
                                                    <p key={i.key} className="flex items-start gap-1.5 text-ink-soft dark:text-slate-400">
                                                        <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${i.serious ? 'bg-rose-500' : 'bg-amber-500'}`} />
                                                        <span className="min-w-0 break-words">{i.text}</span>
                                                    </p>
                                                ))}
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="flex items-center justify-between gap-2 border-t border-ink/5 dark:border-white/5 pl-3 pr-1.5 py-1 text-micro normal-case tracking-normal text-gray-400">
                                        {t('labour.summaryHint')}
                                        <HelpLink article="rota-warnings" />
                                    </p>
                                </div>
                            </Collapse>
                        </div>
                    )}
                    {/* A fresh organization has nowhere to plan yet — say why, offer the fix. */}
                    {!contextLoading && sections.length === 0 && <NoLocationsHint />}
                    {/* Calendar view: a filter that hides every shift would leave blank months. */}
                    {viewMode === 'calendar' && filterActive && visibleShifts.length === 0 && shifts.length > 0 && (
                        <EmptyState
                            icon={FunnelSimpleIcon}
                            title={t('schedule.filterNoShifts')}
                            hint={t('empty.noMatchHint')}
                            action={
                                <Button size="sm" variant="tonal" icon={XIcon} onClick={clearFilters}>
                                    {t('empty.clearFilters')}
                                </Button>
                            }
                        />
                    )}
                    {sections.map((sec) => {
                        const key = sec.id ?? 'none';
                        const isOpen = !collapsed.has(key);
                        return (
                            <section key={key} className={`${cardClass} supports-[overflow:clip]:overflow-clip`}>
                                <div className="flex items-center">
                                    <button
                                        type="button"
                                        onClick={() => toggleSection(key)}
                                        aria-expanded={isOpen}
                                        className="flex-1 min-w-0 flex items-center gap-2.5 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                                    >
                                        <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                            <MapPinIcon weight="fill" className="w-4 h-4" />
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-body-strong text-gray-900 dark:text-white break-words">{sec.name}</span>
                                            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption text-gray-400">
                                                {/* Count + hours + cost stay one unit; only the
                                                    confirmation pill may drop to the next line. */}
                                                <span className="min-w-0 break-words">
                                                    {sec.items.length} {t('schedule.shiftsCount')}
                                                    {rc.enabled &&
                                                        (() => {
                                                            const line = rc.cost.byLocation.get(locKey(sec.id));
                                                            if (!line) return null;
                                                            const m = money(line.cost);
                                                            return (
                                                                <span className="tabular-nums" title={t('cost.hint')}>
                                                                    {' '}· {hrs(line.hours)}
                                                                    {m && ` · ${m}`}
                                                                </span>
                                                            );
                                                        })()}
                                                </span>
                                                {(() => {
                                                    const due = sec.items.filter((s) => s.published && new Date(s.starts_at).getTime() > now);
                                                    if (due.length === 0) return null;
                                                    const done = due.filter((s) => orgConfirmed.has(s.id)).length;
                                                    return (
                                                        <span
                                                            className={`whitespace-nowrap rounded-full px-1.5 text-[10px] font-semibold leading-4 ${
                                                                done === due.length ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            {t('confirm.progress', { done, total: due.length })}
                                                        </span>
                                                    );
                                                })()}
                                            </span>
                                        </span>
                                        <CaretDownIcon
                                            weight="bold"
                                            className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                                        />
                                    </button>
                                    {sec.id && canManage && (
                                        <button
                                            type="button"
                                            onClick={() => (ent.can('coverage') ? setCoverageFor({ id: sec.id!, name: sec.name }) : nudge('coverage'))}
                                            title={t('coverage.title')}
                                            aria-label={`${t('coverage.title')}: ${sec.name}`}
                                            className="shrink-0 p-2 rounded-xl text-gray-400 hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                                        >
                                            <UsersThreeIcon weight="bold" className="w-4 h-4" />
                                        </button>
                                    )}
                                    {sec.items.length > 0 && canManage && (
                                        <button
                                            type="button"
                                            onClick={() => clearLocation(sec.name, sec.items)}
                                            title={t('schedule.clearLocation')}
                                            aria-label={`${t('schedule.clearLocation')}: ${sec.name}`}
                                            className="shrink-0 p-2 mr-2 rounded-xl text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                        >
                                            <EraserIcon weight="bold" className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                {isOpen &&
                                    (viewMode === 'grid' ? (
                                        (() => {
                                            const rows = rowsFor(sec.id, sec.items);
                                            const rowIds = new Set(rows.map((r) => r.id));
                                            const addable = plannableMembers.filter((m) => !rowIds.has(m.id));
                                            return (
                                                <>
                                                    {rows.length === 0 ? (
                                                        personQuery.trim() || roleFilter ? (
                                                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-2.5">
                                                                <p className="text-caption text-ink-soft dark:text-slate-400">{t('schedule.rosterNoMatch')}</p>
                                                                <Button size="sm" variant="ghost" icon={XIcon} onClick={clearFilters}>
                                                                    {t('empty.clearFilters')}
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <p className="px-4 py-3 text-caption text-ink-soft dark:text-slate-400">
                                                                {canManage && addable.length > 0 ? t('schedule.rosterEmpty') : t('schedule.rosterEmptyView')}
                                                            </p>
                                                        )
                                                    ) : (
                                                        <RosterGrid
                                                            monthKey={selectedMonth}
                                                            rows={rows}
                                                            shifts={sec.items}
                                                            code={sec.code}
                                                            leaveFor={(memberId, date) => {
                                                                const e = leaveOn(memberId, date);
                                                                return e ? t(`timeoff.short_${e.kind}` as 'timeoff.short_vacation') : undefined;
                                                            }}
                                                            leaveLocks={(memberId, date) => !!lockingLeaveOn(memberId, date)}
                                                            canManage={canManage}
                                                            onCellTap={(memberId, date) => cellTap(sec.id)(memberId, date)}
                                                            onQuickFill={quickFill(sec.id)}
                                                            onRemoveRow={removeMember(sec.id, sec.items)}
                                                            onOpenProfile={setProfileUserId}
                                                            holidayFor={holidayFor}
                                                            requiredOn={requiredOn(sec.id)}
                                                            availabilityFor={availabilityFor}
                                                            outsideHours={(sh) => isOutsideHours(sh.starts_at, sh.ends_at, hoursOf(sec.id), sh.all_day)}
                                                            isLetter={isLetterShift}
                                                            restFor={(sh) => [...(rest.get(sh.id) ?? []).map(restText), ...shiftLabour(sh).filter(isSerious).map(labourText)]}
                                                            cautionFor={labour.on ? (sh) => shiftLabour(sh).filter((i) => !isSerious(i)).map(labourText) : undefined}
                                                            labourFor={labour.on ? labourFor : undefined}
                                                            sumFor={rc.enabled ? sumFor(sec.id, sec.items) : undefined}
                                                            overtimeFor={rc.enabled ? overtimeText : undefined}
                                                        />
                                                    )}
                                                    {sec.id && canManage && addable.length > 0 && (
                                                        <div className="flex items-center gap-2 px-4 py-2.5 border-t border-gray-50 dark:border-gray-800/60">
                                                            <MemberSearchAdd
                                                                candidates={addable}
                                                                placeholder={t('schedule.addToLocation')}
                                                                onAdd={(userId) => rosterAddM.mutate({ locationId: sec.id!, userId })}
                                                            />
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()
                                    ) : (
                                        <MonthCalendar
                                            monthKey={selectedMonth}
                                            shifts={sec.items}
                                            chipLabel={memberShort}
                                            canManage={canManage}
                                            onDayClick={canManage ? (date) => openDay(date, sec.id) : undefined}
                                            holidayFor={holidayFor}
                                            requiredOn={requiredOn(sec.id)}
                                            isConfirmed={(s) => orgConfirmed.has(s.id)}
                                        />
                                    ))}
                                {canManage && (
                                    <PublishBar
                                        name={sec.name}
                                        count={drafts.byLocation.get(sec.id) ?? 0}
                                        loading={publishM.isPending && publishM.variables?.locationId === sec.id}
                                        disabled={publishM.isPending}
                                        onPublish={() => publish({ locationId: sec.id, name: sec.name })}
                                    />
                                )}
                            </section>
                        );
                    })}
                </div>
            ) : (
                <div ref={monthRef} className="space-y-3">
                    <section className={cardClass}>
                        <MonthCalendar
                            monthKey={selectedMonth}
                            shifts={myShifts}
                            chipLabel={(s) => locationName(s.location_id)}
                            canManage={false}
                            holidayFor={holidayFor}
                            isConfirmed={(s) => confirmations.confirmedIds.has(s.id)}
                        />
                        {myShifts.length === 0 && (
                            <div className="px-4 pb-4 text-center">
                                <p className="text-meta font-semibold text-ink dark:text-white">{t('schedule.noShiftsMonth')}</p>
                                <p className="mx-auto mt-0.5 max-w-xs text-caption text-pretty text-ink-soft dark:text-slate-400">{t('schedule.mineEmptyHint')}</p>
                            </div>
                        )}
                    </section>
                    <UpcomingShifts user={user} shifts={myShifts} locationName={locationName} />
                    <AvailabilityCard user={user} />
                </div>
            )}

            <AnimatePresence>
                {editing && canManage && (
                    <ScheduledShiftEditor
                        // Keyed per day + place: a quick reopen must not reuse the last day's state.
                        key={editing.seq}
                        members={plannableMembers}
                        locations={locations}
                        getDayContext={dayContext}
                        defaultDate={editing.date}
                        defaultLocationId={editing.locationId}
                        onClose={() => setEditing(null)}
                        onSubmit={(values) => applyDayM.mutateAsync(values)}
                        holidayName={holidayFor}
                        availabilityFor={availabilityFor}
                        templates={templateList}
                        hoursFor={hoursOf}
                        warningsFor={editorWarnings}
                        noticeFor={labour.on ? editorNotice : undefined}
                        onSaveTemplate={ent.can('templates') ? (input) => templates.create.mutateAsync(input) : undefined}
                        onRemoveTemplate={(id) => templates.removeQuiet.mutateAsync(id)}
                    />
                )}
                {confirming && (
                    <ConfirmDialog
                        title={confirming.title}
                        message={confirming.message}
                        detail={confirming.detail}
                        confirmLabel={confirming.confirmLabel}
                        onClose={() => setConfirming(null)}
                        onConfirm={confirming.run}
                    />
                )}
                {profileUserId && <UserProfileModal userId={profileUserId} onClose={() => setProfileUserId(null)} />}
                {holidayAsk && (
                    <HolidayWarningDialog
                        date={holidayAsk.date}
                        name={holidayAsk.name}
                        onClose={() => setHolidayAsk(null)}
                        onConfirm={(dontShowAgain) => {
                            if (dontShowAgain) holidayWarn.dismissForever();
                            holidayAsk.run();
                            setHolidayAsk(null);
                        }}
                    />
                )}
                {managingTemplates && user && <TemplatesDialog user={user} onClose={() => setManagingTemplates(false)} />}
                {coverageFor && user && (
                    <CoverageDialog user={user} locationId={coverageFor.id} locationName={coverageFor.name} onClose={() => setCoverageFor(null)} />
                )}
            </AnimatePresence>
        </div>
    );
}
