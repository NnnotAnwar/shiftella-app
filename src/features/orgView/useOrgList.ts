import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@shared/api/supabaseClient';
import { useAuthContext } from '@features/auth/AuthContext';
import { isSuperAdmin } from '@shared/auth/permissions';
import { homeOrgId } from '@shared/types';
import { useTranslation, usePreferences } from '@shared/preferences/PreferencesContext';
import { peopleKey } from '@features/roles/types';
import { rankOrgOptions, type OrgOption, type OrgSummary } from '@features/admin/orgScope';

/**
 * Superadmin only: every organization, light (no member lists), for the
 * switcher in the "working in" banner and in search. The server refuses
 * anyone else (`superadmin_org_list` raises), so the query is also never
 * sent unless the signed-in user is the Superadmin.
 */
export function useOrgList() {
    const { user } = useAuthContext();
    const enabled = !!user && isSuperAdmin(user);
    const q = useQuery({
        queryKey: ['org-view', 'list'],
        queryFn: async (): Promise<OrgSummary[]> => {
            const { data, error } = await supabase.rpc('superadmin_org_list');
            if (error) throw error;
            return (data ?? []) as OrgSummary[];
        },
        enabled,
        staleTime: 60_000,
    });
    const orgs: OrgOption[] = enabled && q.data ? rankOrgOptions(q.data, user ? homeOrgId(user) : null) : [];
    return { orgs, enabled, isLoading: q.isLoading };
}

/** "Hola · yours · admin@x.cz · 3 people · +8 demo" — one line per org. */
export function useOrgLabel() {
    const t = useTranslation();
    const { language } = usePreferences();
    return useCallback(
        (o: OrgOption) =>
            [
                o.name,
                o.mine ? t('admin.orgMine') : null,
                o.duplicate ? o.contact : null,
                t(peopleKey(o.people, language), { n: o.people }),
                o.demo > 0 ? t('admin.orgDemoPeople', { n: o.demo }) : null,
            ]
                .filter(Boolean)
                .join(' · '),
        [t, language],
    );
}
