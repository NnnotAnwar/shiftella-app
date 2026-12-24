import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';
import { newVersionReady } from './newVersion';

/**
 * --- REFRESH ---
 * One tap re-pulls everything on screen. Realtime keeps most lists live, but a
 * phone that slept, a flaky connection or a page without a live channel can
 * still show stale data — this is the always-available way out. The icon
 * spins until the refetch settles (at least briefly, so the tap reads).
 * If a newer version has been released meanwhile, it loads that instead.
 */
export function RefreshButton({ variant = 'header' }: { variant?: 'header' | 'rail' }) {
    const t = useTranslation();
    const qc = useQueryClient();
    const [busy, setBusy] = useState(false);

    const refresh = async () => {
        if (busy) return;
        setBusy(true);
        try {
            const [newer] = await Promise.all([newVersionReady(), qc.invalidateQueries(), new Promise((r) => setTimeout(r, 600))]);
            if (newer) window.location.reload();
        } catch {
            toast(t('common.refreshFailed'), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <button
            type="button"
            onClick={refresh}
            disabled={busy}
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            className={
                variant === 'rail'
                    ? 'relative flex items-center justify-center size-9 rounded-xl transition-colors shrink-0 text-ink-soft dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/5 disabled:opacity-70'
                    : 'p-2 md:p-1.5 rounded-xl md:rounded-lg text-ink-soft dark:text-slate-300 md:dark:text-slate-400 hover:bg-white/70 dark:hover:bg-white/5 active:scale-90 transition-all disabled:opacity-70'
            }
        >
            <ArrowClockwiseIcon weight="bold" className={`${variant === 'rail' ? 'size-4.5' : 'size-5 md:size-4.5'} ${busy ? 'animate-spin' : ''}`} />
        </button>
    );
}
