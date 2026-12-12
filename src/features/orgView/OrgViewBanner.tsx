import { BuildingsIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { homeOrgId } from '@shared/types';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { Select } from '@shared/components/Select';
import { useSwitchOrg } from './useSwitchOrg';
import { useOrgLabel, useOrgList } from './useOrgList';

/**
 * --- ORG VIEW BANNER ---
 * Superadmin only, while working inside someone else's organization: one slim
 * line naming it — and the name is itself the switcher, so moving to another
 * organization works from any page — plus a one-tap way back to their own.
 */
export function OrgViewBanner() {
    const t = useTranslation();
    const { user } = useAuthContext();
    const { switchTo, pending } = useSwitchOrg();
    const { orgs } = useOrgList();
    const label = useOrgLabel();
    const viewingId = user && user.organization_id !== homeOrgId(user) ? user.organization_id : null;

    if (!user || !viewingId) return null;

    return (
        <div className="glass mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl px-3 py-2 ring-1 ring-violet-500/30 [--glass-bg-dark:rgb(139_92_246/0.12)] [--glass-bg:rgb(237_233_254/0.75)]">
            <BuildingsIcon weight="bold" className="size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <div className="min-w-0 flex-1 basis-56">
                <p className="text-micro font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">{t('orgView.workingIn')}</p>
                <Select
                    size="sm"
                    wrap
                    value={viewingId}
                    disabled={pending || orgs.length === 0}
                    onChange={(e) => void switchTo(e.target.value)}
                    aria-label={t('orgView.workingIn')}
                    className="mt-1 w-full sm:max-w-[22rem]"
                >
                    {orgs.length === 0 ? (
                        <option value={viewingId}>…</option>
                    ) : (
                        orgs.map((o) => (
                            <option key={o.id} value={o.id}>
                                {label(o)}
                            </option>
                        ))
                    )}
                </Select>
                <p className="mt-1 text-micro text-ink-soft dark:text-slate-400">{t('orgView.hint')}</p>
            </div>
            <Button size="sm" variant="secondary" className="shrink-0" disabled={pending} onClick={() => void switchTo(homeOrgId(user))}>
                {t('orgView.back')}
            </Button>
        </div>
    );
}
