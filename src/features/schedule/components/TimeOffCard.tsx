import { AnimatePresence } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SunHorizonIcon, CheckIcon, XIcon, PlusIcon, TrashIcon, ScalesIcon } from '@phosphor-icons/react';
import type { Profile, TimeOff } from '@shared/types';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { Select } from '@shared/components/Select';
import { DatePicker } from '@shared/components/DatePicker';
import { Input, Textarea } from '@shared/components/Input';
import { Modal } from '@features/admin/components/Modal';
import { FormError } from '@shared/components/FormError';
import { toast } from '@shared/toast/toastStore';
import { formatDateShort } from '@shared/utils/date';
import { scheduleService } from '../scheduleService';
import { BALANCE_KINDS, KIND_KEYS, LEAVE_KINDS, fmtLeaveHours, leaveErr, todayStr, type LeaveKind } from '../timeOffShared';
import { useAuthContext } from '@features/auth/AuthContext';
import { can } from '@shared/auth/permissions';
import { useInvalidateLeave, useLeaveBalances, useLeaveSettings } from '@features/leave/useLeave';
import { LeaveBalancesModal } from '@features/leave/LeaveBalancesModal';
import type { LeaveBalance } from '@features/leave/leaveService';
import { ownVacationText } from '@features/leave/vacationText';
import { HelpLink } from '@features/help/HelpLink';

/**
 * --- TIME OFF CARD ---
 * Leave management on the schedule page. Managers see pending requests to
 * approve/decline and can enter (pre-approved) leave for their people;
 * members file requests and see their status / withdraw pending ones.
 * Everyone sees their own vacation / náhradní volno balance; people who see
 * requests open everyone's balances (and deciders edit them) from "Balances".
 */

/** "Zbývá dovolené: 96 h z 160 h" / "Náhradní volno k čerpání: 8 h" for a kind that draws on a balance. */
function balanceLine(kind: LeaveKind, b: LeaveBalance | undefined, t: ReturnType<typeof useTranslation>): { text: string; left: number } | null {
    if (!b || !BALANCE_KINDS.has(kind)) return null;
    if (kind === 'vacation') {
        // DPP / DPČ under 80 h worked this year: "earned after 80 h (34 h to go)".
        return { text: ownVacationText(b, t), left: b.vacation_left };
    }
    return { text: t('timeoff.balanceComp', { left: fmtLeaveHours(b.comp_left) }), left: b.comp_left };
}

/** The "request / add leave" dialog — also used by the Requests page. */
export function TimeOffRequestModal({
    members,
    selfId,
    orgId,
    managerMode,
    onClose,
}: {
    members: Profile[];
    selfId: string;
    orgId: string;
    managerMode: boolean;
    onClose: () => void;
}) {
    const { user: me } = useAuthContext();
    // Leave you add for someone else counts as approved only if you may decide
    // requests (the DB: can_review_request) — rota rights alone don't.
    const decidesForOthers = managerMode && can(me, 'requests.decide');
    const t = useTranslation();
    const qc = useQueryClient();
    const invalidateLeave = useInvalidateLeave();
    const settings = useLeaveSettings();
    // Deciders may enter any type; everyone else picks from what the organization offers.
    const kinds = useMemo(
        () => (managerMode ? LEAVE_KINDS : LEAVE_KINDS.filter((k) => (settings.data?.enabled_kinds ?? ['vacation', 'sick', 'other']).includes(k))),
        [managerMode, settings.data],
    );
    const [userId, setUserId] = useState(selfId);
    const [chosenKind, setKind] = useState<TimeOff['kind'] | null>(null);
    const kind: LeaveKind = chosenKind && kinds.includes(chosenKind) ? chosenKind : (kinds[0] ?? 'vacation');
    const [from, setFrom] = useState(todayStr());
    const [to, setTo] = useState(todayStr());
    const [partDay, setPartDay] = useState(false);
    const [hours, setHours] = useState('4');
    const [note, setNote] = useState('');
    const balances = useLeaveBalances(Number(from.slice(0, 4)) || new Date().getFullYear(), BALANCE_KINDS.has(kind));
    const balance = balanceLine(kind, balances.data?.find((b) => b.user_id === userId), t);
    const single = from === to;
    const partHours = single && partDay ? Number(hours.replace(',', '.')) : null;
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async () => {
        setError(null);
        if (to < from) return setError(t('timeoff.badRange'));
        if (partHours !== null && !(partHours > 0 && partHours <= 24)) return setError(t('timeoff.badHours'));
        setBusy(true);
        try {
            await scheduleService.requestTimeOff({
                user_id: userId,
                organization_id: orgId,
                kind,
                starts_on: from,
                ends_on: to,
                hours: partHours,
                note: note.trim() || null,
                // A manager entering leave for someone approves it directly; their
                // own leave is a request like anyone's (someone else approves).
                approved: decidesForOthers && userId !== selfId,
                reviewed_by: decidesForOthers && userId !== selfId ? selfId : null,
            });
            qc.invalidateQueries({ queryKey: ['time-off'] });
            // Approved leave deletes the member's rota shifts on those days (DB trigger).
            qc.invalidateQueries({ queryKey: ['schedule'] });
            invalidateLeave();
            onClose();
        } catch (err) {
            setError(leaveErr(err, t));
            setBusy(false);
        }
    };

    const name = (m: Profile) => [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username;

    return (
        <Modal title={managerMode ? t('timeoff.add') : t('timeoff.request')} onClose={onClose}>
            <div className="space-y-4">
                {managerMode && (
                    <div className="space-y-1.5">
                        <label className="text-label text-gray-400">{t('schedule.member')}</label>
                        <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                            {members.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {name(m)}
                                </option>
                            ))}
                        </Select>
                    </div>
                )}
                <div className="space-y-1.5">
                    <label className="text-label text-gray-400">{t('timeoff.kind')}</label>
                    <Select value={kind} onChange={(e) => setKind(e.target.value as TimeOff['kind'])}>
                        {kinds.map((k) => (
                            <option key={k} value={k}>
                                {t(KIND_KEYS[k])}
                            </option>
                        ))}
                    </Select>
                    {balance && (
                        <p className={`text-caption ${balance.left <= 0 ? 'text-amber-600 dark:text-amber-400' : 'text-ink-soft dark:text-slate-400'}`}>{balance.text}</p>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <label className="text-label text-gray-400">{t('timeoff.from')}</label>
                        <DatePicker value={from} onChange={setFrom} aria-label={t('timeoff.from')} />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-label text-gray-400">{t('timeoff.to')}</label>
                        <DatePicker value={to} onChange={setTo} aria-label={t('timeoff.to')} />
                    </div>
                </div>
                {single && (
                    <div className="flex items-center gap-3">
                        <label className="flex cursor-pointer items-center gap-2 text-meta text-ink dark:text-slate-200">
                            <input type="checkbox" checked={partDay} onChange={(e) => setPartDay(e.target.checked)} className="size-4 accent-emerald-600" />
                            {t('timeoff.partDay')}
                        </label>
                        {partDay && (
                            <label className="flex items-center gap-1.5 text-meta text-ink-soft dark:text-slate-400">
                                <Input
                                    type="number"
                                    min={0.5}
                                    max={24}
                                    step={0.5}
                                    value={hours}
                                    onChange={(e) => setHours(e.target.value)}
                                    aria-label={t('timeoff.hours')}
                                    className="h-9 w-20"
                                />
                                {t('unit.h')}
                            </label>
                        )}
                    </div>
                )}
                {balance && partHours !== null && partHours > balance.left && (
                    <p className="text-caption text-amber-600 dark:text-amber-400">{t('timeoff.overBalance', { left: fmtLeaveHours(balance.left) })}</p>
                )}
                <div className="space-y-1.5">
                    <label className="text-label text-gray-400">{t('schedule.note')}</label>
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={t('schedule.notePlaceholder')} />
                </div>
                <FormError message={error} />
                <div className="flex flex-col-reverse gap-2 min-[360px]:flex-row pt-1">
                    <Button variant="secondary" fullWidth onClick={onClose} disabled={busy}>
                        {t('common.cancel')}
                    </Button>
                    <Button variant="primary" fullWidth loading={busy} onClick={submit}>
                        {busy ? t('common.saving') : managerMode ? t('common.save') : t('timeoff.send')}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

const STATUS_TONE: Record<TimeOff['status'], string> = {
    pending: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
    approved: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
    declined: 'bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400',
};

export function TimeOffCard({
    entries,
    members,
    selfId,
    orgId,
    managerMode,
}: {
    /** This month's leave entries (already scoped by RLS). */
    entries: TimeOff[];
    members: Profile[];
    selfId: string;
    orgId: string;
    managerMode: boolean;
}) {
    const t = useTranslation();
    const qc = useQueryClient();
    const { user } = useAuthContext();
    const [open, setOpen] = useState(false);
    const [balancesOpen, setBalancesOpen] = useState(false);
    const invalidateLeave = useInvalidateLeave();
    const seesBalances = can(user, 'requests.view');
    // The buttons follow the request rights the DB checks (not rota rights):
    // deciding needs Requests → change, removing others' / decided leave Requests → delete.
    const canDecide = can(user, 'requests.decide');
    const canDeleteAny = can(user, 'requests.delete');
    const own = useLeaveBalances(new Date().getFullYear()).data?.find((b) => b.user_id === selfId);

    const invalidate = () => {
        qc.invalidateQueries({ queryKey: ['time-off'] });
        // Approved leave deletes the member's rota shifts on those days (DB trigger).
        qc.invalidateQueries({ queryKey: ['schedule'] });
        invalidateLeave();
    };
    const reviewM = useMutation({
        mutationFn: ({ id, approve }: { id: string; approve: boolean }) => scheduleService.reviewTimeOff(id, approve, selfId),
        onSuccess: invalidate,
        // Someone else may have decided (or the member withdrawn) meanwhile: show the current state.
        onError: (err) => {
            invalidate();
            toast(leaveErr(err, t), 'error');
        },
    });
    // Removing is one tap with Undo: the entry hides at once and is deleted
    // only when the toast's window has passed. A failed delete shows it again.
    const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
    const unhide = (id: string) =>
        setHidden((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    const deleteM = useMutation({
        mutationFn: (id: string) => scheduleService.deleteTimeOff(id),
        onSuccess: invalidate,
        onError: (err, id) => {
            unhide(id);
            invalidate();
            toast(leaveErr(err, t), 'error');
        },
    });

    const withdraw = (e: TimeOff) => {
        setHidden((prev) => new Set(prev).add(e.id));
        toast(t('timeoff.removedToast'), 'success', {
            action: {
                label: t('common.undo'),
                onClick: () => unhide(e.id),
            },
            onExpire: () => deleteM.mutate(e.id),
        });
    };

    const shown = entries.filter((e) => !hidden.has(e.id));
    const visible = managerMode ? shown : shown.filter((e) => e.user_id === selfId);
    const pending = visible.filter((e) => e.status === 'pending');
    const decided = visible.filter((e) => e.status !== 'pending');

    const personName = (e: TimeOff) =>
        `${e.profiles?.first_name ?? ''} ${e.profiles?.last_name ?? ''}`.trim() || e.profiles?.username || '—';
    const range = (e: TimeOff) =>
        e.starts_on === e.ends_on
            ? formatDateShort(`${e.starts_on}T00:00`)
            : `${formatDateShort(`${e.starts_on}T00:00`)} – ${formatDateShort(`${e.ends_on}T00:00`)}`;

    return (
        <section className="glass rounded-2xl p-4 space-y-3">
            {/* Phones: the title row keeps the icon-only "Balances" button at its end, and
                "Request time off" takes its own full-width row below — so no button is
                ever left floating in the middle of a half-empty row (long en/uk/sk labels).
                From sm up everything fits on one row. */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <SunHorizonIcon weight="fill" className="w-4 h-4" />
                </span>
                <div className="flex flex-1 items-center gap-1 text-body-strong text-gray-900 dark:text-white">
                    <span className="whitespace-nowrap">
                        {t('timeoff.title')}
                        {pending.length > 0 && <span className="text-amber-500 font-normal"> · {pending.length}</span>}
                    </span>
                    <HelpLink article={seesBalances ? 'leave-balances' : 'request-time-off'} />
                </div>
                {seesBalances && (
                    <Button size="sm" variant="ghost" icon={ScalesIcon} onClick={() => setBalancesOpen(true)} aria-label={t('leave.balances')} title={t('leave.balances')} className="max-sm:w-9 max-sm:px-0">
                        <span className="hidden sm:inline">{t('leave.balances')}</span>
                    </Button>
                )}
                <Button size="sm" variant="tonal" icon={PlusIcon} onClick={() => setOpen(true)} className="max-sm:w-full">
                    {managerMode ? t('timeoff.add') : t('timeoff.request')}
                </Button>
            </div>

            {own && (
                <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-caption text-ink-soft tabular-nums dark:text-slate-400" data-testid="own-balance">
                    <span>{ownVacationText(own, t)}</span>
                    {(own.comp_left !== 0 || own.comp_earned > 0) && <span>{t('timeoff.balanceComp', { left: fmtLeaveHours(own.comp_left) })}</span>}
                </p>
            )}

            {visible.length > 0 && (
                <ul className="motion-list space-y-1.5">
                    {[...pending, ...decided].map((e) => (
                        <li key={e.id} className="flex items-center gap-2 text-small">
                            {/* Kind badge + name on the first line, dates · hours · note
                                below — full width for the text, wrapping, nothing cut off on phones. */}
                            <span className="min-w-0 flex-1 text-gray-700 dark:text-gray-200">
                                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-micro font-bold normal-case tracking-normal ${STATUS_TONE[e.status]}`}>
                                        {t(KIND_KEYS[e.kind])}
                                    </span>
                                    {managerMode && <span className="min-w-0 break-words font-semibold">{personName(e)}</span>}
                                </span>
                                <span className={`mt-0.5 block break-words ${managerMode ? 'text-caption text-gray-500 dark:text-gray-400' : ''}`}>
                                    {range(e)}
                                    {e.hours != null && e.hours > 0 && (BALANCE_KINDS.has(e.kind) || e.hours_auto === false) ? (
                                        <span className="text-gray-400 tabular-nums"> · {fmtLeaveHours(e.hours)}</span>
                                    ) : null}
                                    {e.note ? <span className="text-gray-400"> · {e.note}</span> : null}
                                </span>
                            </span>
                            {e.status === 'pending' && managerMode && e.user_id !== selfId && canDecide ? (
                                <span className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => reviewM.mutate({ id: e.id, approve: true })}
                                        aria-label={`${t('common.approve')}: ${personName(e)}, ${t(KIND_KEYS[e.kind])}, ${range(e)}`}
                                        className="flex size-8 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors"
                                    >
                                        <CheckIcon weight="bold" className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => reviewM.mutate({ id: e.id, approve: false })}
                                        aria-label={`${t('common.reject')}: ${personName(e)}, ${t(KIND_KEYS[e.kind])}, ${range(e)}`}
                                        className="flex size-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                    >
                                        <XIcon weight="bold" className="w-4 h-4" />
                                    </button>
                                </span>
                            ) : (e.user_id === selfId && e.status === 'pending') || (managerMode && canDeleteAny) ? (
                                <button
                                    onClick={() => withdraw(e)}
                                    aria-label={`${t('timeoff.withdraw')}: ${t(KIND_KEYS[e.kind])}, ${range(e)}`}
                                    title={t('timeoff.withdraw')}
                                    className="shrink-0 flex size-8 items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:text-gray-500 dark:hover:bg-red-900/20 transition-colors"
                                >
                                    <TrashIcon weight="bold" className="size-4" />
                                </button>
                            ) : (
                                <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-micro font-bold normal-case tracking-normal ${STATUS_TONE[e.status]}`}>
                                    {t(e.status === 'approved' ? 'timeoff.approved' : e.status === 'declined' ? 'timeoff.declined' : 'timeoff.waiting')}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <AnimatePresence>
                {balancesOpen && <LeaveBalancesModal key="balances" selfId={selfId} canDecide={can(user, 'requests.decide')} onClose={() => setBalancesOpen(false)} />}
                {open && (
                    <TimeOffRequestModal
                        key="request"
                        members={members}
                        selfId={selfId}
                        orgId={orgId}
                        managerMode={managerMode}
                        onClose={() => setOpen(false)}
                    />
                )}
            </AnimatePresence>
        </section>
    );
}
