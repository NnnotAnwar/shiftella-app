import { useMemo, useState } from 'react';
import { MagnifyingGlassIcon, WarningIcon, WifiHighIcon, XIcon } from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { Input } from '@shared/components/Input';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { formatDateShort } from '@shared/utils/date';
import { MAX_VENUE_NETWORKS, type VenueMember } from './venueNetworkService';
import { useVenueNetwork } from './useVenueNetwork';
import { pickableMembers, memberLabel } from './exemptionPicker';
import { useUndoableRemove } from '@shared/hooks/useUndoableRemove';

/**
 * --- LOCATION → VENUE NETWORK ---
 * Inside the location editor (people with Locations → change, Team plan):
 *   • the saved networks (≤ 3) — each with its name, address and save date;
 *   • "Use the network I'm connected to now" — the server reads the address;
 *   • the switch "Check clock-ins against the venue network" (needs a network);
 *   • exceptions: people who may clock in from elsewhere (still marked).
 * Everything saves at once. The rule itself lives in the database trigger.
 */
export function VenueNetworkSettings({ locationId, organizationId, checkOn }: { locationId: string; organizationId: string; checkOn: boolean }) {
    const t = useTranslation();
    const { networks, exemptions, members, addCurrent, remove, setCheck, setExemptions } = useVenueNetwork(locationId, organizationId);
    const [label, setLabel] = useState('');
    // Removing a network is one tap + Undo: it can only be saved again on site.
    const undo = useUndoableRemove((id) => remove.mutateAsync(id));
    const list = (networks.data ?? []).filter((n) => !undo.hidden.has(n.id));
    const full = list.length >= MAX_VENUE_NETWORKS;
    const none = !networks.isLoading && list.length === 0;
    // The server switches the check off with the last network; mirror that here.
    const on = checkOn && list.length > 0;

    // A network removed a moment ago is only hidden until its Undo toast ends:
    // finish those deletes first, or re-adding the same network would return the
    // hidden row and the delete would then remove it (and the 3-network limit
    // would still count it).
    const [flushing, setFlushing] = useState(false);
    const save = async () => {
        if (flushing || addCurrent.isPending) return; // a double tap
        setFlushing(true);
        try {
            await undo.flush();
        } finally {
            setFlushing(false);
        }
        addCurrent.mutate(label.trim() || null, {
            onSuccess: () => setLabel(''),
        });
    };

    return (
        <div className="space-y-2.5 rounded-xl bg-white/55 p-3 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
            <p className="text-eyebrow text-ink-soft dark:text-slate-400">{t('venueNet.title')}</p>
            <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('venueNet.hint')}</p>

            {list.length > 0 && (
                <ul className="motion-list space-y-1.5">
                    {list.map((n, i) => (
                        <li key={n.id} className="flex items-center gap-2 rounded-lg bg-white/70 py-1.5 pl-2.5 pr-1 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                            <WifiHighIcon weight="bold" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                            <div className="min-w-0 flex-1">
                                <p className="text-small-strong break-words text-ink dark:text-white">{n.label || t('venueNet.unnamed', { n: i + 1 })}</p>
                                <p className="text-caption break-all text-ink-soft dark:text-slate-400">
                                    <span className="tabular-nums">{n.network}</span> · {t('venueNet.savedAt', { date: formatDateShort(n.created_at) })}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => undo.remove(n.id)}
                                aria-label={t('venueNet.remove')}
                                title={t('venueNet.remove')}
                                className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-40 dark:text-slate-400 md:size-8"
                            >
                                <XIcon weight="bold" className="size-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {full ? (
                <p className="text-caption text-ink-soft dark:text-slate-400">{t('venueNet.err.limit')}</p>
            ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                        value={label}
                        onChange={(e) => setLabel(e.target.value.slice(0, 40))}
                        placeholder={t('venueNet.labelPlaceholder')}
                        aria-label={t('venueNet.labelPlaceholder')}
                        maxLength={40}
                        className="min-w-0"
                    />
                    <Button type="button" variant="tonal" size="sm" icon={WifiHighIcon} loading={addCurrent.isPending || flushing} onClick={save} className="shrink-0 whitespace-normal text-left">
                        {t('venueNet.useCurrent')}
                    </Button>
                </div>
            )}

            {/* The switch: only with at least one saved network. */}
            <div className="flex items-start justify-between gap-3 pt-1">
                <div className="min-w-0">
                    <p className={`text-meta font-semibold text-ink dark:text-white ${none ? 'opacity-50' : ''}`}>{t('venueNet.check')}</p>
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">
                        {none ? t('venueNet.checkNeedsNetwork') : t('venueNet.checkHint')}
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={t('venueNet.check')}
                    disabled={none || setCheck.isPending}
                    onClick={() => setCheck.mutate(!on)}
                    className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                >
                    <span className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-300 ease-(--ease-spring) ${on ? 'translate-x-4' : ''}`} />
                </button>
            </div>
            {on && (
                <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-caption text-pretty text-amber-800 dark:text-amber-200">
                    <WarningIcon weight="bold" className="mt-px size-3.5 shrink-0" aria-hidden />
                    {t('venueNet.ispWarning')}
                </p>
            )}

            {list.length > 0 && (
                <ExemptionPicker
                    members={members.data ?? []}
                    selected={exemptions.data ?? []}
                    onChange={(ids) => setExemptions.mutate(ids)}
                />
            )}
        </div>
    );
}

/** Search + chips multi-select of the organization's people (fits a 360 px phone). */
function ExemptionPicker({ members, selected, onChange }: { members: VenueMember[]; selected: string[]; onChange: (ids: string[]) => void }) {
    const t = useTranslation();
    const [query, setQuery] = useState('');
    const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
    const results = useMemo(() => pickableMembers(members, selected, query), [members, selected, query]);

    return (
        <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
            <p className="text-meta font-semibold text-ink dark:text-white">{t('venueNet.exemptions')}</p>
            <div className="flex flex-wrap gap-1.5">
                {selected.length === 0 && <span className="text-caption text-ink-soft dark:text-slate-400">{t('venueNet.exemptionsNone')}</span>}
                {selected.map((id) => {
                    const m = byId.get(id);
                    const name = m ? memberLabel(m) : t('common.unknown');
                    return (
                        <span key={id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-500/10 py-0.5 pl-2.5 pr-0.5 text-caption font-semibold text-emerald-800 dark:text-emerald-200">
                            <span className="truncate">{name}</span>
                            <button
                                type="button"
                                onClick={() => onChange(selected.filter((x) => x !== id))}
                                aria-label={t('venueNet.exemptRemove', { name })}
                                className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-emerald-500/20"
                            >
                                <XIcon weight="bold" className="size-3" />
                            </button>
                        </span>
                    );
                })}
            </div>
            <Input icon={MagnifyingGlassIcon} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('venueNet.exemptionsSearch')} aria-label={t('venueNet.exemptionsSearch')} />
            {query.trim() !== '' && (
                <ul className="max-h-48 overflow-y-auto rounded-lg ring-1 ring-ink/5 dark:ring-white/6">
                    {results.length === 0 && <li className="px-3 py-2 text-caption text-ink-soft dark:text-slate-400">{t('venueNet.exemptionsNoMatch')}</li>}
                    {results.map((m) => (
                        <li key={m.id}>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange([...selected, m.id]);
                                    setQuery('');
                                }}
                                className="block w-full px-3 py-2 text-left text-small text-ink transition-colors hover:bg-emerald-500/10 dark:text-white"
                            >
                                {memberLabel(m)}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
