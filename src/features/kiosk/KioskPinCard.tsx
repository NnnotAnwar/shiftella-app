import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DeviceTabletIcon, WarningIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { useEntitlements } from '@features/billing/useBilling';
import { can, outranks } from '@shared/auth/permissions';
import { Button } from '@shared/components/Button';
import { Input } from '@shared/components/Input';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';
import type { Profile } from '@shared/types';
import { PIN_MAX, isValidPin, isWeakPin } from './kioskLogic';
import { kioskService } from './kioskService';

type Member = Pick<Profile, 'id' | 'organization_id' | 'role' | 'org_role'>;

const UNDO_MS = 5000;

/**
 * --- KIOSK PIN (profile) ---
 * The member sets / changes their own 4–6 digit PIN for the shared tablet;
 * people with Team "change" over them can reset it (one tap, Undo) — the member
 * then sets a new one. Only "has a PIN" is ever read back; the PIN is stored
 * as a bcrypt hash. An easy PIN (1111, 1234) gets a warning, never a block.
 * Renders nothing on plans without timesheets or for people who may not see it.
 */
export function KioskPinCard({ member }: { member: Member }) {
    const t = useTranslation();
    const { user } = useAuthContext();
    const ent = useEntitlements();
    const qc = useQueryClient();
    const [editing, setEditing] = useState(false);
    const [pin, setPin] = useState('');
    const [pendingReset, setPendingReset] = useState(false);

    const isSelf = !!user && user.id === member.id;
    const manages = !!user && !isSelf && outranks(user, member);
    const canSee = isSelf || (manages && can(user, 'members.view'));
    const canReset = manages && can(user, 'members.manage');
    const enabled = !!user && canSee && ent.can('attendanceControl');
    const key = ['kiosk-pin', member.id] as const;

    const status = useQuery({ queryKey: key, queryFn: () => kioskService.pinStatus(member.id), enabled });

    const save = useMutation({
        mutationFn: (p: string) => kioskService.setPin(p),
        onSuccess: () => {
            qc.setQueryData(key, true);
            setEditing(false);
            setPin('');
            toast(t('kioskPin.saved'), 'success');
        },
        onError: () => toast(t('kioskPin.error'), 'error'),
    });

    if (!enabled) return null;

    const hasPin = status.data === true && !pendingReset;

    const reset = () => {
        setPendingReset(true);
        toast(t('kioskPin.resetDone'), 'success', {
            duration: UNDO_MS,
            action: { label: t('common.undo'), onClick: () => setPendingReset(false) },
            onExpire: () => {
                kioskService
                    .clearPin(member.id)
                    .then(() => qc.setQueryData(key, false))
                    .catch(() => toast(t('kioskPin.error'), 'error'))
                    .finally(() => setPendingReset(false));
            },
        });
    };

    const weak = isWeakPin(pin);

    return (
        <section className="glass rounded-2xl px-3.5 py-2.5 space-y-2" aria-label={t('kioskPin.title')}>
            <div className="flex items-center gap-2">
                <DeviceTabletIcon weight="bold" className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="text-meta font-semibold text-ink dark:text-white flex-1 min-w-0">{t('kioskPin.title')}</h3>
                {status.isLoading ? null : (
                    <span
                        className={`rounded-full px-2 py-0.5 text-caption font-medium ${hasPin ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'}`}
                    >
                        {t(hasPin ? 'kioskPin.set' : 'kioskPin.notSet')}
                    </span>
                )}
            </div>

            {isSelf && !hasPin && !editing && !status.isLoading && (
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('kioskPin.hint')}</p>
            )}

            {isSelf && editing && (
                <form
                    className="space-y-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (isValidPin(pin)) save.mutate(pin);
                    }}
                >
                    <Input
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label={t('kioskPin.field')}
                        placeholder={t('kioskPin.field')}
                        value={pin}
                        maxLength={PIN_MAX}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, PIN_MAX))}
                        autoFocus
                    />
                    {weak && (
                        <p className="flex items-start gap-1.5 text-caption text-amber-700 dark:text-amber-400">
                            <WarningIcon weight="bold" className="mt-px size-3.5 shrink-0" />
                            {t('kioskPin.weak')}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setEditing(false);
                                setPin('');
                            }}
                            disabled={save.isPending}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button type="submit" size="sm" loading={save.isPending} disabled={!isValidPin(pin)}>
                            {t('common.save')}
                        </Button>
                    </div>
                </form>
            )}

            {!editing && (isSelf || (canReset && hasPin)) && (
                <div className="flex flex-wrap justify-end gap-2">
                    {isSelf && (
                        <Button type="button" size="sm" variant="tonal" onClick={() => setEditing(true)}>
                            {t(hasPin ? 'kioskPin.change' : 'kioskPin.setButton')}
                        </Button>
                    )}
                    {canReset && hasPin && (
                        <Button type="button" size="sm" variant="ghost" onClick={reset}>
                            {t('kioskPin.reset')}
                        </Button>
                    )}
                </div>
            )}
        </section>
    );
}
