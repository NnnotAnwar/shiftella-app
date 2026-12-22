import { useState } from 'react';
import { GlobeHemisphereEastIcon, XIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { formatUtcOffset, timeZoneMismatch } from '@shared/utils/teamTimeZone';

const DISMISS_KEY = 'tz-notice-dismissed';

function readDismissed(): string | null {
    try {
        return localStorage.getItem(DISMISS_KEY);
    } catch {
        return null;
    }
}

/**
 * --- TIME ZONE NOTICE ---
 * The app shows times in the device's time zone; the team plans in Czech time.
 * When the two differ (a phone set to another zone), one slim line says so —
 * otherwise every shift silently looks an hour or more off. Dismissed per
 * device offset: travelling on to yet another zone shows it again.
 */
export function TimeZoneNotice() {
    const t = useTranslation();
    const [mismatch] = useState(() => timeZoneMismatch());
    const [dismissed, setDismissed] = useState(() => !!mismatch && readDismissed() === String(mismatch.device));

    if (!mismatch || dismissed) return null;

    const dismiss = () => {
        setDismissed(true);
        try {
            localStorage.setItem(DISMISS_KEY, String(mismatch.device));
        } catch {
            /* per-session only */
        }
    };

    return (
        <div
            role="status"
            className="glass mb-3 flex items-start gap-2.5 rounded-xl px-3 py-2 ring-1 ring-amber-500/35 [--glass-bg-dark:rgb(245_158_11/0.12)] [--glass-bg:rgb(254_243_199/0.75)]"
        >
            <GlobeHemisphereEastIcon weight="bold" className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <p className="min-w-0 flex-1 text-meta text-ink dark:text-white">
                {t('timezone.notice', { device: formatUtcOffset(mismatch.device), team: formatUtcOffset(mismatch.team) })}
            </p>
            <button
                type="button"
                onClick={dismiss}
                aria-label={t('common.close')}
                className="shrink-0 rounded-lg p-1 text-ink-soft hover:bg-ink/5 dark:text-slate-400 dark:hover:bg-white/5"
            >
                <XIcon weight="bold" className="size-3.5" />
            </button>
        </div>
    );
}
