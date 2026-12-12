import { Link } from 'react-router-dom';
import { MapPinPlusIcon, MapPinIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { canManageLocations } from '@shared/auth/permissions';
import { buttonClass } from '@shared/components/buttonStyles';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/** Opens Team → Locations with the "new location" form already open. */
export const ADD_LOCATION_PATH = '/admin?tab=locations&new=1';

/**
 * --- NO LOCATIONS YET ---
 * Every clock-in and planned shift happens at a location, so an organization
 * without one is a dead end everywhere (Home's Start button, the location
 * picker, the shift editor). This says why, and — for whoever may add
 * locations — gives the one button that moves things on. Everyone else learns
 * that their manager hasn't set one up yet.
 * `card`: a glass card (Home, Team → Locations). `inline`: plain, for sheets,
 * popovers and modals that already have their own frame.
 */
export function NoLocationsHint({
    variant = 'card',
    onAdd,
    className = '',
}: {
    variant?: 'card' | 'inline';
    /** Replaces the link (e.g. Team page opens its own form, with the plan check). */
    onAdd?: () => void;
    className?: string;
}) {
    const t = useTranslation();
    const { user } = useAuthContext();
    const manager = !!user && canManageLocations(user);

    const action = manager ? (
        onAdd ? (
            <button type="button" onClick={onAdd} className={buttonClass({ size: 'sm' })}>
                <MapPinPlusIcon weight="bold" className="size-4" aria-hidden />
                {t('noLoc.add')}
            </button>
        ) : (
            <Link to={ADD_LOCATION_PATH} className={buttonClass({ size: 'sm' })}>
                <MapPinPlusIcon weight="bold" className="size-4" aria-hidden />
                {t('noLoc.add')}
            </Link>
        )
    ) : null;

    return (
        <div
            className={`flex flex-col items-center text-center ${variant === 'card' ? 'glass rounded-2xl px-5 py-6' : 'px-3 py-4'} ${className}`}
            role="status"
        >
            <div className="mb-2.5 flex size-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                <MapPinIcon weight="duotone" className="size-6" aria-hidden />
            </div>
            <p className="text-body-strong text-pretty text-ink dark:text-white">{manager ? t('noLoc.title') : t('noLoc.staffTitle')}</p>
            <p className="mt-1 max-w-xs text-caption text-pretty text-ink-soft dark:text-slate-400">
                {manager ? t('noLoc.hint') : t('noLoc.staffHint')}
            </p>
            {action && <div className="mt-3.5">{action}</div>}
        </div>
    );
}
