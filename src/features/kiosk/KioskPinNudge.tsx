import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CaretRightIcon, DeviceTabletIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { useEntitlements } from '@features/billing/useBilling';
import { isSuperAdmin } from '@shared/auth/permissions';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { KIOSK_PIN_FOCUS, kioskPinNeededKey } from './kioskLogic';
import { kioskService } from './kioskService';

/**
 * --- "SET YOUR KIOSK PIN" LINE (Home) ---
 * One compact line, one tap → Settings with the PIN form open. Shown only when
 * the server says so (kiosk_pin_needed: no PIN yet, a paired tablet where the
 * member appears, a plan with the kiosk, never a Superadmin); it disappears as
 * soon as the PIN is saved. Nothing to show = nothing rendered.
 */
export function KioskPinNudge({ className = 'mb-3' }: { className?: string }) {
    const t = useTranslation();
    const { user } = useAuthContext();
    const ent = useEntitlements();
    const enabled = !!user && !isSuperAdmin(user) && !ent.isLoading && ent.can('attendanceControl');
    const needed = useQuery({
        queryKey: [...kioskPinNeededKey, user?.id],
        queryFn: () => kioskService.pinNeeded(),
        enabled,
        staleTime: 5 * 60_000,
    });
    if (!enabled || needed.data !== true) return null;

    return (
        <Link
            to="/settings"
            state={KIOSK_PIN_FOCUS}
            className={`glass flex items-center gap-2.5 rounded-xl px-3 py-2 ring-1 ring-amber-500/30 transition-colors hover:bg-white/60 dark:hover:bg-white/5 ${className}`}
        >
            <DeviceTabletIcon weight="fill" className="size-4 shrink-0 text-amber-500" aria-hidden />
            <p className="min-w-0 flex-1 text-meta text-ink dark:text-white">
                <span className="font-semibold">{t('kioskPin.nudge')}</span>
                <span className="text-ink-soft dark:text-slate-400"> · {t('kioskPin.nudgeSub')}</span>
            </p>
            <CaretRightIcon weight="bold" className="size-3.5 shrink-0 text-ink-soft dark:text-slate-400" aria-hidden />
        </Link>
    );
}
