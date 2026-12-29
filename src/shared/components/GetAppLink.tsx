import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { DeviceMobileIcon } from '@phosphor-icons/react';
import { GOOGLE_PLAY_URL } from '@shared/brand';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { deviceOs } from '@shared/utils/deviceOs';
import { buttonClass, type Size } from './buttonStyles';

/** The help article with the iPhone steps (Safari → Add to Home Screen). */
const INSTALL_PAGE = '/docs/install-app';

interface Props {
    size?: Size;
    className?: string;
    /** Show the Google Play button on a computer too (where the text around it is about the app). */
    onComputer?: boolean;
    /** Leave out the iPhone link: the steps are already on the screen. */
    androidOnly?: boolean;
}

/**
 * "Get the app" for the device in the visitor's hand, as a quiet button: Google
 * Play on Android, the Home Screen steps on an iPhone or iPad. Nothing in the
 * native apps, which are already installed. A plain phone icon on purpose: Google
 * allows its Play logo only inside the official badge.
 */
export function GetAppLink({ size = 'md', className = '', onComputer, androidOnly }: Props) {
    const { t } = usePreferences();
    if (Capacitor.isNativePlatform()) return null;
    const os = deviceOs();
    const cls = `${buttonClass({ variant: 'secondary', size })} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${className}`;
    const icon = <DeviceMobileIcon weight="bold" aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />;

    if (os === 'ios') {
        return androidOnly ? null : (
            <Link to={INSTALL_PAGE} className={cls}>
                {icon}
                {t('app.addToHome')}
            </Link>
        );
    }
    if (os === 'other' && !onComputer) return null;
    return (
        <a href={GOOGLE_PLAY_URL} target="_blank" rel="noopener" className={cls}>
            {icon}
            {t('app.googlePlay')}
        </a>
    );
}
