import { useEffect } from 'react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { PageHeader } from '@shared/components/PageHeader';
import { UpdatesFeed } from './UpdatesFeed';
import { markUpdatesSeen } from './updatesSeen';

/**
 * --- WHAT'S NEW (/whats-new, in the app) ---
 * The changelog inside the app shell, for everyone. Opening it clears the
 * nav badge. The same posts are public at /updates for visitors.
 */
export function WhatsNewPage() {
    const { t } = usePreferences();

    useEffect(() => markUpdatesSeen(), []);

    return (
        <div className="mx-auto max-w-3xl px-1 pb-10">
            <PageHeader eyebrow={t('updates.eyebrow')} title={t('nav.updates')} description={t('updates.description')} />
            <UpdatesFeed />
        </div>
    );
}
