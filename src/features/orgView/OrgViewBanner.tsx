import { useQuery } from '@tanstack/react-query';
import { BuildingsIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { supabase } from '@shared/api/supabaseClient';
import { homeOrgId } from '@shared/types';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { useSwitchOrg } from './useSwitchOrg';

/**
 * --- ORG VIEW BANNER ---
 * Superadmin only, while working inside someone else's organization: one slim
 * line naming it, so it's never a surprise whose rota or timesheets are on
 * screen, with a one-tap way back to their own.
 */
export function OrgViewBanner() {
    const t = useTranslation();
    const { user } = useAuthContext();
    const { switchTo, pending } = useSwitchOrg();
    const viewingId = user && user.organization_id !== homeOrgId(user) ? user.organization_id : null;

    const nameQ = useQuery({
        queryKey: ['org-view', 'name', viewingId],
        queryFn: async () => {
            const { data, error } = await supabase.from('organizations').select('name').eq('id', viewingId!).single();
            if (error) throw error;
            return (data as { name: string }).name;
        },
        enabled: !!viewingId,
        staleTime: 5 * 60_000,
    });

    if (!user || !viewingId) return null;

    return (
        <div className="glass mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl px-3 py-2 ring-1 ring-violet-500/30 [--glass-bg-dark:rgb(139_92_246/0.12)] [--glass-bg:rgb(237_233_254/0.75)]">
            <BuildingsIcon weight="bold" className="size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <div className="min-w-0 flex-1">
                <p className="text-meta font-semibold text-ink dark:text-white break-words">
                    {t('orgView.viewing', { name: nameQ.data ?? '…' })}
                </p>
                <p className="text-micro text-ink-soft dark:text-slate-400">{t('orgView.hint')}</p>
            </div>
            <Button size="sm" variant="secondary" className="shrink-0" disabled={pending} onClick={() => void switchTo(homeOrgId(user))}>
                {t('orgView.back')}
            </Button>
        </div>
    );
}
