import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@features/auth/AuthContext';
import { homeOrgId } from '@shared/types';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/**
 * Superadmin: switch the organization the whole app works in. Every cached
 * query belongs to the previous org, so the cache is reset afterwards — lists
 * refetch for the new org instead of flashing the old one.
 */
export function useSwitchOrg() {
    const { user, switchOrg } = useAuthContext();
    const qc = useQueryClient();
    const t = useTranslation();
    const [pending, setPending] = useState(false);

    const switchTo = useCallback(
        async (orgId: string) => {
            if (!user || orgId === user.organization_id) return;
            setPending(true);
            try {
                await switchOrg(orgId === homeOrgId(user) ? null : orgId);
                await qc.resetQueries();
            } catch {
                toast(t('orgView.switchError'), 'error');
            } finally {
                setPending(false);
            }
        },
        [user, switchOrg, qc, t],
    );

    return { switchTo, pending };
}
