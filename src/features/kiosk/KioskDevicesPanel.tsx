import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowClockwiseIcon, DeviceTabletIcon, PlusIcon, TrashIcon, WarningIcon } from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { IS_DEMO_BUILD } from '@shared/demoBuild';
import { Input } from '@shared/components/Input';
import { Select } from '@shared/components/Select';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';
import { formatClock, formatDateTime } from '@shared/utils/date';
import { QrCode } from './QrCode';
import { kioskPairUrl } from './kioskLink';
import { formatPairCode } from './kioskLogic';
import { kioskService, type KioskDevice, type KioskPairingCode } from './kioskService';
import { NoLocationsHint } from '@features/locations/components/NoLocationsHint';

const UNDO_MS = 5000;

/**
 * --- KIOSK TABLETS (managers, on their own device) ---
 * "Add tablet" makes a one-time code (10 min) shown with a QR of
 * /kiosk?code=…; the tablet opens that link or types the code — nobody signs in
 * on the tablet. The list shows each tablet's state; "Show who is at work"
 * toggles the live tiles + Today view on that tablet; Remove (one tap, Undo)
 * stops it at once. Gated by Locations "change" (`locations.manage`) — the
 * caller renders this only for those people; the server checks it too.
 */
export function KioskDevicesPanel({ locationId, locations }: { locationId?: string; locations?: { id: string; name: string }[] }) {
    const t = useTranslation();
    const qc = useQueryClient();
    const key = ['kiosk', 'devices', locationId ?? 'all'] as const;
    const devices = useQuery({ queryKey: key, queryFn: () => kioskService.list(locationId ?? null) });

    const [adding, setAdding] = useState(false);
    const [label, setLabel] = useState('');
    const [loc, setLoc] = useState(locationId ?? locations?.[0]?.id ?? '');
    const [code, setCode] = useState<(KioskPairingCode & { label: string }) | null>(null);
    const [hidden, setHidden] = useState<Set<string>>(new Set());

    const refresh = () => qc.invalidateQueries({ queryKey: ['kiosk', 'devices'] });
    // Org-wide panel in a fresh organization: a device belongs to a location, so add one first.
    const noLocations = !locationId && !!locations && locations.length === 0;

    const create = useMutation({
        mutationFn: () => kioskService.create(loc, label.trim() || null),
        onSuccess: (c) => {
            setCode({ ...c, label: label.trim() });
            setAdding(false);
            setLabel('');
            void refresh();
        },
        onError: (e) => toast(e instanceof Error && e.message.startsWith('PLAN_FEATURE') ? t('kiosk.err.plan') : t('kiosk.manageError'), 'error'),
    });
    const newCode = useMutation({
        mutationFn: (d: KioskDevice) => kioskService.newCode(d.id).then((c) => ({ ...c, label: d.label })),
        onSuccess: (c) => {
            setCode(c);
            void refresh();
        },
        onError: () => toast(t('kiosk.manageError'), 'error'),
    });
    const toggleScope = useMutation({
        mutationFn: (d: KioskDevice) => kioskService.setBoardScope(d.id, d.board_scope === 'organization' ? 'location' : 'organization'),
        onSuccess: () => void refresh(),
        onError: () => toast(t('kiosk.manageError'), 'error'),
    });
    const toggleBoard = useMutation({
        mutationFn: (d: KioskDevice) => kioskService.setShowBoard(d.id, !d.show_board),
        onSuccess: () => void refresh(),
        onError: () => toast(t('kiosk.manageError'), 'error'),
    });

    const remove = (d: KioskDevice) => {
        // Hide now; revoke for real once the Undo window has passed.
        setHidden((h) => new Set(h).add(d.id));
        if (code?.id === d.id) setCode(null);
        toast(t('kiosk.removed', { name: d.label }), 'success', {
            duration: UNDO_MS,
            action: {
                label: t('common.undo'),
                onClick: () =>
                    setHidden((h) => {
                        const n = new Set(h);
                        n.delete(d.id);
                        return n;
                    }),
            },
            onExpire: () => {
                kioskService
                    .revoke(d.id)
                    .catch(() => toast(t('kiosk.manageError'), 'error'))
                    .finally(() => void refresh());
            },
        });
    };

    const list = (devices.data ?? []).filter((d) => !hidden.has(d.id));
    // "Now" = when the list was fetched (it refetches on focus / after each change).
    const now = devices.dataUpdatedAt;

    return (
        <section className="space-y-2 rounded-xl bg-white/55 p-3 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6" aria-label={t('kiosk.manageTitle')}>
            <div className="flex items-center gap-2">
                <DeviceTabletIcon weight="bold" className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <p className="text-eyebrow text-ink-soft dark:text-slate-400 flex-1">{t('kiosk.manageTitle')}</p>
                {!adding && !noLocations && (
                    <Button type="button" size="sm" variant="tonal" icon={PlusIcon} onClick={() => setAdding(true)}>
                        {t('kiosk.addTablet')}
                    </Button>
                )}
            </div>
            <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('kiosk.manageHint')}</p>
            {/* Browser demo only: open this browser tab as the demo's paired kiosk. */}
            {IS_DEMO_BUILD && (
                <Link to="/kiosk?demo=1" className="inline-flex text-caption font-semibold text-emerald-700 underline underline-offset-2 dark:text-emerald-400">
                    {t('kiosk.demoOpen')}
                </Link>
            )}

            {adding && (
                // Not a <form>: this panel sits inside the location form.
                <div className="space-y-2">
                    <Input
                        aria-label={t('kiosk.labelField')}
                        placeholder={t('kiosk.labelPlaceholder')}
                        value={label}
                        maxLength={60}
                        onChange={(e) => setLabel(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                if (loc) create.mutate();
                            }
                        }}
                        autoFocus
                    />
                    {!locationId && locations && (
                        <Select size="sm" fullWidth aria-label={t('admin.colLocation')} value={loc} onChange={(e) => setLoc(e.target.value)}>
                            {locations.map((l) => (
                                <option key={l.id} value={l.id}>
                                    {l.name}
                                </option>
                            ))}
                        </Select>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)} disabled={create.isPending}>
                            {t('common.cancel')}
                        </Button>
                        <Button type="button" size="sm" onClick={() => create.mutate()} loading={create.isPending} disabled={!loc}>
                            {t('kiosk.makeCode')}
                        </Button>
                    </div>
                </div>
            )}

            {code && (
                <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 text-center ring-1 ring-ink/10 dark:bg-white/8 dark:ring-white/10" data-testid="kiosk-code">
                    <p className="text-meta font-semibold text-ink dark:text-white">{t('kiosk.codeFor', { name: code.label || t('kiosk.title') })}</p>
                    <p className="font-display text-3xl font-bold tracking-[0.15em] tabular-nums text-ink dark:text-white">{formatPairCode(code.code)}</p>
                    <QrCode value={kioskPairUrl(code.code)} label={t('kiosk.qrLabel')} className="size-40 rounded-lg p-1" />
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">
                        {t('kiosk.codeHint', { time: formatClock(code.expires_at) })}
                    </p>
                    <p className="text-caption break-all text-ink-soft dark:text-slate-400">{kioskPairUrl(code.code)}</p>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setCode(null)}>
                        {t('kiosk.done')}
                    </Button>
                </div>
            )}

            {devices.isLoading ? (
                <p className="text-caption text-ink-soft dark:text-slate-400">{t('common.loading')}</p>
            ) : devices.isError ? (
                <p className="text-caption text-red-600 dark:text-red-400">{t('kiosk.manageError')}</p>
            ) : list.length === 0 ? (
                noLocations ? <NoLocationsHint variant="inline" /> : <p className="text-caption text-ink-soft dark:text-slate-400">{t('kiosk.noTablets')}</p>
            ) : (
                <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                    {list.map((d) => {
                        const expired = !d.paired_at && (!d.code_expires_at || Date.parse(d.code_expires_at) < now);
                        return (
                            <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                                <div className="min-w-0 flex-1">
                                    <p className="text-meta font-semibold text-ink dark:text-white break-words">
                                        {d.label}
                                        {!locationId && <span className="font-normal text-ink-soft dark:text-slate-400"> · {d.location_name}</span>}
                                    </p>
                                    <p className="text-caption text-ink-soft dark:text-slate-400">
                                        {d.paired_at
                                            ? d.last_seen_at
                                                ? t('kiosk.lastSeen', { date: formatDateTime(d.last_seen_at) }) +
                                                  (d.last_seen_on_site ? ` · ${t('kiosk.onSite')}` : '')
                                                : t('kiosk.pairedAt', { date: formatDateTime(d.paired_at) })
                                            : expired
                                              ? t('kiosk.codeExpired')
                                              : t('kiosk.waiting', { time: formatClock(d.code_expires_at) })}
                                    </p>
                                    {d.paired_at && d.last_seen_on_site === false ? (
                                        <p className="mt-0.5 flex items-start gap-1 text-caption font-medium text-amber-700 dark:text-amber-400">
                                            <WarningIcon weight="bold" className="mt-px size-3.5 shrink-0" />
                                            {t('kiosk.offSiteNow')}
                                        </p>
                                    ) : d.paired_at && d.last_off_site_at ? (
                                        <p className="mt-0.5 text-caption text-amber-700 dark:text-amber-400">
                                            {t('kiosk.offSiteOnce', { date: formatDateTime(d.last_off_site_at) })}
                                        </p>
                                    ) : null}
                                    {d.paired_at && (
                                        <label className="mt-1 flex items-center gap-2 text-caption text-ink dark:text-slate-200">
                                            <input
                                                type="checkbox"
                                                checked={d.show_board}
                                                disabled={toggleBoard.isPending}
                                                onChange={() => toggleBoard.mutate(d)}
                                                className="size-4 accent-emerald-600"
                                            />
                                            {t('kiosk.showBoard')}
                                        </label>
                                    )}
                                    {d.paired_at && (
                                        <label
                                            className={`mt-1 ml-6 flex items-center gap-2 text-caption ${d.show_board ? 'text-ink dark:text-slate-200' : 'text-ink-soft/60 dark:text-slate-500'}`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={d.show_board && d.board_scope === 'organization'}
                                                disabled={!d.show_board || toggleScope.isPending}
                                                onChange={() => toggleScope.mutate(d)}
                                                className="size-4 accent-emerald-600"
                                            />
                                            {t('kiosk.allLocations')}
                                        </label>
                                    )}
                                </div>
                                {!d.paired_at && (
                                    <Button type="button" size="sm" variant="ghost" icon={ArrowClockwiseIcon} onClick={() => newCode.mutate(d)} loading={newCode.isPending}>
                                        {t('kiosk.newCode')}
                                    </Button>
                                )}
                                <Button type="button" size="sm" variant="ghost" icon={TrashIcon} onClick={() => remove(d)}>
                                    {t('kiosk.remove')}
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
