import { Capacitor } from '@capacitor/core';
import { DeviceMobileIcon } from '@phosphor-icons/react';
import { GOOGLE_PLAY_URL } from '@shared/brand';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buttonClass, type Size } from './buttonStyles';

/**
 * "Get it on Google Play" as a quiet button (landing page, docs, help). Nothing
 * in the native apps: they are already installed, and an iPhone app must not
 * point at another store. A plain phone icon on purpose: Google allows its Play
 * logo only inside the official badge.
 */
export function GooglePlayLink({ size = 'md', className = '' }: { size?: Size; className?: string }) {
    const { t } = usePreferences();
    if (Capacitor.isNativePlatform()) return null;
    return (
        <a
            href={GOOGLE_PLAY_URL}
            target="_blank"
            rel="noopener"
            className={`${buttonClass({ variant: 'secondary', size })} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${className}`}
        >
            <DeviceMobileIcon weight="bold" aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />
            {t('app.googlePlay')}
        </a>
    );
}
