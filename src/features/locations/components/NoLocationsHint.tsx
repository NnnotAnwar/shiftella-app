import { Link } from 'react-router-dom';
import { MapPinPlusIcon, MapPinIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { canManageLocations } from '@shared/auth/permissions';
import { buttonClass } from '@shared/components/buttonStyles';
import { EmptyState } from '@shared/components/EmptyState';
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
        <EmptyState
            icon={MapPinIcon}
            variant={variant}
            title={manager ? t('noLoc.title') : t('noLoc.staffTitle')}
            hint={manager ? t('noLoc.hint') : t('noLoc.staffHint')}
            action={action}
            className={className}
        />
    );
}
