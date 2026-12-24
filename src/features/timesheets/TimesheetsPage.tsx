import { useMemo, useRef, useState } from 'react';
import { dropdownSide, DROPDOWN_SIDE_CLASS } from '@shared/utils/dropdownSide';
import { RoleBadge } from '@shared/components/RoleBadge';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
    MagnifyingGlassIcon,
    CaretRightIcon,
    CaretLeftIcon,
    PlusIcon,
    DownloadSimpleIcon,
    UsersThreeIcon,
    FilePdfIcon,
    FileXlsIcon,
    FileCsvIcon,
    ClockUserIcon,
    CalculatorIcon,
    NotePencilIcon,
    HandshakeIcon,
    DeviceTabletIcon,
    WifiSlashIcon,
    XIcon,
    type Icon,
} from '@phosphor-icons/react';

import { useAuthContext } from '@features/auth/AuthContext';
import { can, canEditTimesheetOf } from '@shared/auth/permissions';
import { DataTable, type Column } from '@shared/components/DataTable';
import { EmptyState } from '@shared/components/EmptyState';
import { Button } from '@shared/components/Button';
import { MonthPicker } from '@shared/components/MonthPicker';
import { ActionButtons } from '@features/admin/components/ActionButtons';
import { ConfirmDialog } from '@features/admin/components/Modal';
import { UserProfileModal } from '@features/profile/components/UserProfileModal';
import { getFullInitials } from '@shared/utils/getInitials';
import { AvatarPhoto } from '@shared/avatars/AvatarPhoto';
import { usePreferences, useTranslation } from '@shared/preferences/PreferencesContext';
import { type Shift, type Profile } from '@shared/types';
import { shiftHours, fmtHours, fmtDuration, shiftGrossHours, shiftBreakHours } from '@features/shifts/shiftStats';
import { formatClock, formatDateShort, monthShort, monthKey, weekdayShort } from '@shared/utils/date';

import { timesheetService } from './timesheetService';
import { type ExportFormat, makeExportLabels } from './exportShifts';
import { shareOrExport, shareOrExportAll } from '@shared/utils/shareExport';
import { useTimesheetRealtime } from './useTimesheetRealtime';
import { ShiftEditorModal, type ShiftFormValues } from './components/ShiftEditorModal';
import { PageHeader } from '@shared/components/PageHeader';
import { PayrollExportModal } from './payroll/PayrollExportModal';
import { HelpLink } from '@features/help/HelpLink';
import { useNotesForShifts } from '@features/shiftNotes/useShiftNotes';
import { RoleFilter, matchesRole } from '@features/roles/RoleFilter';
import { Modal } from '@features/admin/components/Modal';
import { KioskDevicesPanel } from '@features/kiosk/KioskDevicesPanel';
import { useEntitlements, useUpgradeNudge } from '@features/billing/useBilling';
import { Rolling } from '@shared/motion/Rolling';

const EXPORT_FORMATS = [
    { fmt: 'pdf' as const, label: 'PDF', Icon: FilePdfIcon },
    { fmt: 'excel' as const, label: 'Excel', Icon: FileXlsIcon },
    { fmt: 'csv' as const, label: 'CSV', Icon: FileCsvIcon },
];


function memberName(m: Profile): string {
    return [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username;
}

/** Clocked in or out off the venue network (server flag; warning only). */
function isOffSite(s: Shift): boolean {
    return s.clock_in_on_site === false || s.clock_out_on_site === false;
}

/** Small amber chip: "Clock-out off the venue network" (or clock-in, or both); the tooltip explains it's only a note. */
function OffSiteMarker({ shift }: { shift: Shift }) {
    const t = useTranslation();
    const detail = [
        shift.clock_in_on_site === false ? t('venueNet.offSiteIn') : null,
        shift.clock_out_on_site === false ? t('venueNet.offSiteOut') : null,
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <span
            title={t('venueNet.offSiteTooltip')}
            className="mt-0.5 inline-flex w-fit max-w-full items-start gap-1 rounded-md bg-amber-500/12 px-1.5 py-px text-caption text-amber-700 dark:text-amber-300"
        >
            <WifiSlashIcon weight="bold" className="mt-px size-3 shrink-0" aria-hidden />
            <span className="break-words">{detail}</span>
        </span>
    );
}

function fmtTimeRange(s: Shift): string {
    const start = formatClock(s.started_at);
    const end = formatClock(s.ended_at);
    return `${start} – ${end}`;
}

/** Download button with a PDF/Excel/CSV dropdown, used for single + bulk export. */
function ExportMenu({
    open,
    setOpen,
    onPick,
    disabled,
    title,
    Icon: TriggerIcon,
    busy,
    onLocked,
}: {
    open: boolean;
    setOpen: (v: boolean) => void;
    onPick: (fmt: ExportFormat) => void;
    disabled?: boolean;
    title: string;
    Icon: Icon;
    busy?: boolean;
    /** Exports aren't in the plan: the button shows the upgrade nudge instead of the menu. */
    onLocked?: () => void;
}) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const [side, setSide] = useState<'left' | 'right'>('right');
    return (
        <div className="relative" ref={wrapRef}>
            <button
                onClick={() => {
                    if (onLocked) return onLocked();
                    if (!open) setSide(dropdownSide(wrapRef.current, 176));
                    setOpen(!open);
                }}
                disabled={disabled}
                title={title}
                aria-label={title}
                aria-busy={busy}
                className="glass flex items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all disabled:opacity-40"
            >
                {busy ? (
                    <span className="w-4 h-4 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
                ) : (
                    <TriggerIcon weight="bold" className="w-4 h-4" />
                )}
            </button>
            <AnimatePresence>
                {open && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                        <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 4, scale: 1 }}
                            exit={{ opacity: 0, y: 8, scale: 0.95 }}
                            className={`glass glass-menu absolute ${DROPDOWN_SIDE_CLASS[side]} top-full z-50 w-44 rounded-2xl p-1.5 overflow-hidden`}
                        >
                            {EXPORT_FORMATS.map(({ fmt, label, Icon: FmtIcon }) => (
                                <button
                                    key={fmt}
                                    onClick={() => onPick(fmt)}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-small text-gray-700 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-white/5 transition-colors"
                                >
                                    <FmtIcon weight="bold" className="w-4 h-4 text-emerald-500" />
                                    {label}
                                </button>
                            ))}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
}

/**
 * --- TIMESHEETS PAGE ---
 * Managers and above (rank >= 20) pick a member, review their shifts for a month
 * (or all-time), edit/add/delete them (when they out-rank the member), and
 * export the timesheet as PDF / Excel / CSV for signing. Every administrative
 * change is recorded in the Activity Log.
 */
export function TimesheetsPage() {
    const { user } = useAuthContext();
    if (user && !can(user, 'timesheets.view')) return <Navigate to="/" replace />;
    return <TimesheetsInner />;
}

function TimesheetsInner() {
    const { user } = useAuthContext();
    const t = useTranslation();
    const { language } = usePreferences();
    const qc = useQueryClient();
    useTimesheetRealtime();

    // Allow deep-linking a member (e.g. from the Activity Log: /timesheets?member=ID).
    const [searchParams, setSearchParams] = useSearchParams();
    const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('member'));
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [month, setMonth] = useState<string | null>(() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    });
    // `seq` keys the editor: every open is a fresh form, even reopening the same
    // shift (or "new") while the previous one is still animating out.
    const [editing, setEditing] = useState<{ shift: Shift | null; seq: number } | null>(null);
    const openSeq = useRef(0);
    const [deleting, setDeleting] = useState<Shift | null>(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [exportAllOpen, setExportAllOpen] = useState(false);
    const [exportingAll, setExportingAll] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [payrollOpen, setPayrollOpen] = useState(false);
    const [kioskOpen, setKioskOpen] = useState(false);
    const ent = useEntitlements();
    const nudge = useUpgradeNudge();
    // Hours are on every plan; exports (incl. payroll data) and corrections are Team.
    const canExport = ent.can('exports');
    const lockedExport = canExport ? undefined : () => nudge('exports');
    // Kiosk tablets: Locations "change" + the Team plan (the server checks both).
    const canKiosk = !!user && can(user, 'locations.manage') && ent.can('attendanceControl');
    const kioskLocationsQ = useQuery({
        queryKey: ['timesheets', 'kiosk-locations'],
        queryFn: () => timesheetService.getAllLocations(),
        enabled: kioskOpen,
    });

    const backToList = () => {
        setSelectedId(null);
        if (searchParams.has('member')) setSearchParams({}, { replace: true });
    };

    const membersQ = useQuery({
        queryKey: ['timesheets', 'members'],
        queryFn: () => timesheetService.getMembers(),
        enabled: !!user,
    });
    const members = membersQ.data ?? [];
    const selected = members.find((m) => m.id === selectedId) ?? null;

    const locationsQ = useQuery({
        queryKey: ['timesheets', 'locations', selected?.organization_id],
        queryFn: () => timesheetService.getOrgLocations(selected!.organization_id),
        enabled: !!selected,
    });
    const locations = useMemo(() => locationsQ.data ?? [], [locationsQ.data]);

    const shiftsQ = useQuery({
        queryKey: ['timesheets', 'shifts', selectedId],
        queryFn: () => timesheetService.getMemberShifts(selectedId!),
        enabled: !!selectedId,
    });

    const locationName = useMemo(() => {
        const map = new Map(locations.map((l) => [l.id, l.name]));
        return (id: string) => map.get(id) ?? t('common.unknown');
    }, [locations, t]);

    const shifts = useMemo(() => {
        const all = shiftsQ.data ?? [];
        return month ? all.filter((s) => monthKey(s.started_at) === month) : all;
    }, [shiftsQ.data, month]);

    // Shift notes left by the member (shown under the time in each row).
    const shiftIds = useMemo(() => shifts.map((s) => s.id), [shifts]);
    const { byShift: notesByShift } = useNotesForShifts(shiftIds, !!selectedId);

    const totals = useMemo(() => {
        let gross = 0;
        let net = 0;
        for (const s of shifts) {
            gross += shiftGrossHours(s);
            net += shiftHours(s);
        }
        const offSite = shifts.filter(isOffSite).length;
        return { gross, net, brk: gross - net, count: shifts.length, offSite };
    }, [shifts]);

    // Corrections (add / edit / delete) are Team; on Free the timesheet is read-only.
    const canEdit = !!(user && selected && canEditTimesheetOf(user, selected)) && ent.can('timesheetEdits');
    // Period for the exported document — `YYYY-MM`, or all-time.
    const periodLabel = month ?? t('overview.allTime');

    const invalidate = () =>
        Promise.all([
            qc.invalidateQueries({ queryKey: ['timesheets', 'shifts', selectedId] }),
            qc.invalidateQueries({ queryKey: ['timesheets', 'audit'] }),
        ]);

    const filteredMembers = members.filter((m) => {
        if (!matchesRole(m, roleFilter)) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            memberName(m).toLowerCase().includes(q) ||
            m.username.toLowerCase().includes(q) ||
            (m.email ?? '').toLowerCase().includes(q)
        );
    });

    const handleSubmit = async (values: ShiftFormValues) => {
        if (!selectedId) return;
        if (editing?.shift) {
            await timesheetService.updateShift(editing.shift.id, values);
        } else {
            await timesheetService.createShift({ user_id: selectedId, ...values });
        }
        await invalidate();
    };

    const handleDelete = async () => {
        if (!deleting) return;
        await timesheetService.deleteShift(deleting.id);
        await invalidate();
    };

    const doExport = async (fmt: ExportFormat) => {
        if (!selected) return;
        setExportOpen(false);
        setExporting(true);
        try {
            await shareOrExport({ employeeName: memberName(selected), periodLabel, shifts, locationName, labels: makeExportLabels(t, language) }, fmt);
        } finally {
            setExporting(false);
        }
    };

    // Export every member's timesheet for the selected period in one document.
    const doExportAll = async (fmt: ExportFormat) => {
        setExportAllOpen(false);
        setExportingAll(true);
        try {
            const [allShifts, allLocations] = await Promise.all([
                timesheetService.getMonthShifts(month),
                timesheetService.getAllLocations(),
            ]);
            const locMap = new Map(allLocations.map((l) => [l.id, l.name]));
            const byUser = new Map<string, Shift[]>();
            for (const s of allShifts) {
                const arr = byUser.get(s.user_id) ?? [];
                arr.push(s);
                byUser.set(s.user_id, arr);
            }
            const groups = members
                .map((m) => ({ employeeName: memberName(m), shifts: byUser.get(m.id) ?? [] }))
                .filter((g) => g.shifts.length > 0)
                .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

            await shareOrExportAll({
                periodLabel,
                locationName: (id) => locMap.get(id) ?? t('common.unknown'),
                groups,
                labels: makeExportLabels(t, language),
            }, fmt);
        } finally {
            setExportingAll(false);
        }
    };

    // -----------------------------------------------------------------
    // Shift table columns
    // -----------------------------------------------------------------
    const columns: Column<Shift>[] = [
        {
            key: 'date',
            header: t('overview.colDate'),
            width: 'w-16 sm:w-24',
            className: 'whitespace-nowrap',
            footer: <span className="text-label text-gray-400">{t('overview.total')}</span>,
            render: (s) => {
                const d = new Date(s.started_at);
                return (
                    <div className="flex flex-col">
                        <span className="text-small-strong dark:text-white">
                            {d.getDate()} {monthShort(d)}
                        </span>
                        <span className="text-micro text-gray-400">{weekdayShort(d)}</span>
                    </div>
                );
            },
        },
        {
            key: 'location',
            header: t('overview.colLocationTime'),
            className: 'w-full',
            footer: (
                <div className="flex flex-col">
                    <span className="sm:hidden text-caption text-gray-500 dark:text-gray-400 tabular-nums">
                        {fmtHours(totals.gross)} · −{fmtHours(totals.brk)}
                    </span>
                    {totals.offSite > 0 && (
                        <span className="flex items-center gap-1 text-caption text-amber-700 dark:text-amber-300">
                            <WifiSlashIcon weight="bold" className="size-3 shrink-0" aria-hidden />
                            {t('venueNet.offSiteCount', { n: totals.offSite })}
                        </span>
                    )}
                </div>
            ),
            render: (s) => {
                const gross = shiftGrossHours(s);
                const brk = shiftBreakHours(s);
                return (
                    <div className="flex flex-col min-w-0">
                        <span className="text-small-strong text-gray-700 dark:text-gray-200 break-words">{locationName(s.location_id)}</span>
                        <span className="text-caption text-gray-400 tabular-nums">
                            {fmtTimeRange(s)}
                            {s.clock_source === 'kiosk' && (
                                <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle text-ink-soft dark:text-slate-400" title={t('kiosk.viaKioskBadge')}>
                                    <DeviceTabletIcon weight="bold" className="size-3" aria-hidden />
                                    {t('kiosk.viaKioskBadge')}
                                </span>
                            )}
                        </span>
                        <span className="sm:hidden text-caption text-gray-400 tabular-nums">
                            {t('overview.colGross')} {fmtDuration(gross)}{brk > 0 ? ` · −${fmtDuration(brk)}` : ''}
                        </span>
                        {isOffSite(s) && <OffSiteMarker shift={s} />}
                        {(notesByShift.get(s.id) ?? []).map((n) => (
                            <span key={n.id} title={n.body} className="mt-0.5 flex items-start gap-1 text-caption text-ink-soft dark:text-slate-400">
                                {n.handover ? (
                                    <HandshakeIcon weight="bold" className="mt-px size-3 shrink-0 text-amber-600 dark:text-amber-300" aria-label={t('notes.handoverBadge')} />
                                ) : (
                                    <NotePencilIcon weight="bold" className="mt-px size-3 shrink-0" aria-label={t('notes.noteLabel')} />
                                )}
                                <span className="whitespace-pre-wrap break-words">{n.body}</span>
                            </span>
                        ))}
                    </div>
                );
            },
        },
        {
            key: 'gross',
            header: t('overview.colGross'),
            align: 'right',
            width: 'w-28', // "7 год 50 хв" (uk) must fit
            hideOnMobile: true,
            className: 'text-xs font-bold tabular-nums whitespace-nowrap text-gray-600 dark:text-gray-300',
            footer: <span className="text-xs font-bold tabular-nums dark:text-white">{fmtHours(totals.gross)}</span>,
            render: (s) => fmtDuration(shiftGrossHours(s)),
        },
        {
            key: 'break',
            header: t('overview.colBreak'),
            align: 'right',
            width: 'w-24',
            hideOnMobile: true,
            className: 'text-xs font-bold tabular-nums text-amber-500',
            footer: <span className="text-xs font-bold tabular-nums text-amber-500">-{fmtHours(totals.brk)}</span>,
            render: (s) => {
                const brk = shiftBreakHours(s);
                return brk > 0 ? `-${fmtDuration(brk)}` : '—';
            },
        },
        {
            key: 'net',
            header: t('overview.colNet'),
            align: 'right',
            // Narrow on phones (the duration wraps "8 h / 15 min") so the location column keeps room.
            width: canEdit ? 'w-16 sm:w-28' : 'w-20 sm:w-28',
            footer: <span className="text-xs font-bold tabular-nums sm:whitespace-nowrap text-emerald-600 dark:text-emerald-400">{fmtHours(totals.net)}</span>,
            render: (s) => {
                const ongoing = !s.ended_at;
                return (
                    <>
                        <span className={`block text-xs font-bold tabular-nums sm:whitespace-nowrap ${ongoing ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {fmtDuration(shiftHours(s))}
                        </span>
                        {ongoing && <span className="block text-micro text-amber-500">{t('overview.live')}</span>}
                    </>
                );
            },
        },
        ...(canEdit
            ? [
                {
                    key: 'actions',
                    header: '',
                    align: 'right' as const,
                    width: 'w-16 sm:w-24',
                    render: (s: Shift) => (
                        <div className="flex justify-end">
                            <ActionButtons name={`${formatDateShort(s.started_at)} ${fmtTimeRange(s)}`} onEdit={() => setEditing({ shift: s, seq: ++openSeq.current })} onDelete={() => setDeleting(s)} />
                        </div>
                    ),
                },
            ]
            : []),
    ];

    // -----------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------
    return (
        <div className="space-y-4 px-1 pb-10">
            <PageHeader
                eyebrow={t('admin.administration')}
                title={t('nav.timesheets')}
                help={<HelpLink article="timesheets" />}
                actions={
                    <>
                        <div className="flex flex-wrap items-center gap-2">
                            {selected ? (
                                <ExportMenu
                                    open={exportOpen}
                                    setOpen={setExportOpen}
                                    onPick={doExport}
                                    disabled={shifts.length === 0 || exporting}
                                    busy={exporting}
                                    title={t('ts.exportThis')}
                                    Icon={DownloadSimpleIcon}
                                    onLocked={lockedExport}
                                />
                            ) : (
                                <ExportMenu
                                    open={exportAllOpen}
                                    setOpen={setExportAllOpen}
                                    onPick={doExportAll}
                                    disabled={exportingAll || members.length === 0}
                                    title={t('ts.exportAll')}
                                    Icon={UsersThreeIcon}
                                    busy={exportingAll}
                                    onLocked={lockedExport}
                                />
                            )}
                            {!selected && (
                                <button
                                    onClick={() => (canExport ? setPayrollOpen(true) : nudge('exports'))}
                                    disabled={!month || members.length === 0}
                                    title={month ? t('payroll.button') : t('payroll.pickMonth')}
                                    aria-label={t('payroll.button')}
                                    className="glass flex items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all disabled:opacity-40"
                                >
                                    <CalculatorIcon weight="bold" className="w-4 h-4" />
                                </button>
                            )}
                            {!selected && canKiosk && (
                                <button
                                    onClick={() => setKioskOpen(true)}
                                    title={t('kiosk.manageTitle')}
                                    aria-label={t('kiosk.manageTitle')}
                                    className="glass flex items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all"
                                >
                                    <DeviceTabletIcon weight="bold" className="w-4 h-4" />
                                </button>
                            )}
                            <Link
                                to="/notes"
                                title={t('notes.pageTitle')}
                                aria-label={t('notes.pageTitle')}
                                className="glass flex items-center justify-center w-9 h-9 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all"
                            >
                                <NotePencilIcon weight="bold" className="w-4 h-4" />
                            </Link>
                            <MonthPicker value={month} onChange={setMonth} />
                        </div>
                    </>
                }
            />

            {/* MEMBER PICKER */}
            {!selected ? (
                <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                    <RoleFilter
                        organizationId={user?.organization_id}
                        value={roleFilter}
                        onChange={setRoleFilter}
                        className="w-full sm:w-48 shrink-0"
                    />
                    <div className="relative flex-1 min-w-0">
                        <MagnifyingGlassIcon weight="bold" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder={t('ts.searchEmployees')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full rounded-xl border border-ink/10 bg-white/70 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-soft/70 outline-none focus:border-emerald-500/50 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500 transition-all"
                        />
                    </div>
                    </div>

                    <DataTable
                        rows={filteredMembers}
                        rowKey={(m) => m.id}
                        isLoading={membersQ.isLoading}
                        emptyState={
                            <EmptyState
                                icon={MagnifyingGlassIcon}
                                title={t('state.empty', { label: t('admin.nounEmployees') })}
                                hint={search.trim() || roleFilter ? t('empty.noMatchHint') : undefined}
                                action={
                                    (search.trim() || roleFilter) && (
                                        <Button size="sm" variant="tonal" icon={XIcon} onClick={() => { setSearch(''); setRoleFilter(''); }}>
                                            {t('empty.clearFilters')}
                                        </Button>
                                    )
                                }
                            />
                        }
                        onRowClick={(m) => { setSelectedId(m.id); setSearch(''); }}
                        columns={[
                            {
                                key: 'employee',
                                header: t('admin.colEmployee'),
                                render: (m) => (
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40 border-2 border-white dark:border-white/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-micro shrink-0 overflow-hidden">
                                            <AvatarPhoto userId={m.id}>{getFullInitials(m.first_name, m.last_name)}</AvatarPhoto>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-body-strong text-gray-900 dark:text-white break-words sm:truncate">{memberName(m)}</p>
                                            <p className="text-micro text-emerald-600 dark:text-emerald-400 normal-case [overflow-wrap:anywhere] sm:truncate">@{m.username}</p>
                                            {/* Phones: the role sits under the name at full width (its column is hidden). */}
                                            <span className="sm:hidden mt-1 block"><RoleBadge profile={m} /></span>
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                key: 'role',
                                header: t('profile.field.role'),
                                align: 'right',
                                width: 'w-40',
                                hideOnMobile: true,
                                render: (m) => (
                                    <RoleBadge profile={m} />
                                ),
                            },
                            {
                                key: 'caret',
                                header: '',
                                align: 'right',
                                width: 'w-10 sm:w-12',
                                render: () => <CaretRightIcon weight="bold" className="w-4 h-4 text-gray-300 inline" />,
                            },
                        ]}
                    />
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Selected member header */}
                    <div className="glass flex items-center gap-3 p-3 rounded-2xl">
                        <button
                            onClick={backToList}
                            className="shrink-0 p-2 -ml-1 rounded-xl text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-white/5 transition-colors"
                            aria-label={t('ts.backToEmployees')}
                        >
                            <CaretLeftIcon weight="bold" className="w-5 h-5" />
                        </button>
                        <button
                            onClick={() => setProfileOpen(true)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl -m-1 p-1 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                            aria-label={t('ts.viewProfile', { name: memberName(selected) })}
                        >
                            <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/40 border-2 border-white dark:border-white/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-xs font-bold shrink-0 overflow-hidden">
                                <AvatarPhoto userId={selected.id}>{getFullInitials(selected.first_name, selected.last_name)}</AvatarPhoto>
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-body-strong text-gray-900 dark:text-white truncate">{memberName(selected)}</p>
                                <p className="text-micro text-emerald-600 dark:text-emerald-400 truncate normal-case">@{selected.username}</p>
                            </div>
                        </button>
                        <RoleBadge profile={selected} className="shrink-0" />
                    </div>

                    {/* Summary stats */}
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { label: t('ts.netHours'), value: fmtHours(totals.net) },
                            { label: t('overview.shifts'), value: String(totals.count) },
                            { label: t('ts.breaks'), value: fmtHours(totals.brk) },
                        ].map((s) => (
                            <div key={s.label} className="glass p-3 rounded-2xl">
                                <p className="text-micro text-gray-400 mb-1 truncate">{s.label}</p>
                                <p className="text-metric text-emerald-600 dark:text-emerald-400"><Rolling value={s.value} /></p>
                            </div>
                        ))}
                    </div>

                    {/* Table header + add */}
                    <div className="flex items-center justify-between gap-2 px-1">
                        <p className="text-caption leading-relaxed text-gray-400">
                            {t('ts.netExplainFull')}
                        </p>
                        {canEdit && (
                            <button
                                onClick={() => setEditing({ shift: null, seq: ++openSeq.current })}
                                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-label shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 active:scale-95 transition-all"
                            >
                                <PlusIcon weight="bold" className="w-4 h-4" /> {t('ts.addShift')}
                            </button>
                        )}
                    </div>

                    {/* DataTable renders its own skeleton while loading and the rich
                        empty state below when there are genuinely no shifts. */}
                    <DataTable
                        rows={shifts}
                        rowKey={(s) => s.id}
                        columns={columns}
                        isLoading={shiftsQ.isLoading}
                        emptyState={
                            <EmptyState
                                icon={ClockUserIcon}
                                title={month ? t('ts.noShiftsMonth') : t('ts.noShiftsYet')}
                                hint={canEdit ? t('ts.emptyHintAdd') : t('ts.emptyHintMonth')}
                            />
                        }
                    />
                </div>
            )}

            {/* Editor modal */}
            <AnimatePresence>
                {editing && selected && (
                    <ShiftEditorModal
                        // Keyed: reopening during the exit animation must not reuse the last form's state.
                        key={editing.seq}
                        member={selected}
                        shift={editing.shift}
                        locations={locations}
                        onClose={() => setEditing(null)}
                        onSubmit={handleSubmit}
                    />
                )}
            </AnimatePresence>

            {/* Delete confirm */}
            <AnimatePresence>
                {deleting && (
                    <ConfirmDialog
                        title={t('ts.deleteShiftTitle')}
                        message={t('ts.deleteShiftMessage')}
                        confirmLabel={t('common.delete')}
                        onConfirm={handleDelete}
                        onClose={() => setDeleting(null)}
                    />
                )}
                {profileOpen && selected && (
                    <UserProfileModal userId={selected.id} onClose={() => setProfileOpen(false)} />
                )}
                {payrollOpen && month && (
                    <PayrollExportModal month={month} members={members} onClose={() => setPayrollOpen(false)} />
                )}
                {kioskOpen && (
                    <Modal title={t('kiosk.manageTitle')} subtitle={t('nav.timesheets')} onClose={() => setKioskOpen(false)}>
                        {kioskLocationsQ.data ? (
                            <KioskDevicesPanel locations={kioskLocationsQ.data.filter((l) => !l.archived_at).map((l) => ({ id: l.id, name: l.name }))} />
                        ) : (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('common.loading')}</p>
                        )}
                    </Modal>
                )}
            </AnimatePresence>
        </div>
    );
}
