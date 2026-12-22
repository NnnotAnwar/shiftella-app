import { BuildingsIcon, MapPinIcon, UsersIcon } from '@phosphor-icons/react';
import type { Organization } from '@/shared/types';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { ActionButtons } from './ActionButtons';
import { EmptyState } from './AdminStateViews';
import { OrgPlanBadge } from '@features/billing/OrgPlanAdmin';
import { useAllOrgPlans } from '@features/billing/useBilling';

function OrgIdentity({ org }: { org: Organization }) {
    return (
        <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 flex items-center justify-center shrink-0">
                <BuildingsIcon className="w-4 h-4 sm:w-5 sm:h-5" weight="bold" />
            </div>
            <div className="min-w-0">
                <h3 className="text-body-strong dark:text-white break-words lg:truncate">{org.name}</h3>
                <p className="text-micro text-gray-400 normal-case [overflow-wrap:anywhere] lg:truncate">{org.slug}</p>
            </div>
        </div>
    );
}

export function OrganizationsList({
    items,
    isLoading,
    onOpen,
    onEdit,
    onDelete,
}: {
    items: Organization[];
    isLoading: boolean;
    /** Row tap: show this organization's people on the Employees tab. */
    onOpen?: (org: Organization) => void;
    onEdit: (org: Organization) => void;
    onDelete: (org: Organization) => void;
}) {
    const t = useTranslation();
    const { rows: plans } = useAllOrgPlans();
    const columns: Column<Organization>[] = [
        { key: 'org', header: t('profile.field.organization'), render: (org) => <OrgIdentity org={org} /> },
        {
            key: 'plan',
            header: t('billing.planColumn'),
            width: 'w-32',
            render: (org) => <OrgPlanBadge row={plans.get(org.id)} />,
            // Phone card: plan · locations · people on one line, with the tabs' own icons.
            cardRender: (org) => (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <OrgPlanBadge row={plans.get(org.id)} />
                    <span className="inline-flex items-center gap-1 tabular-nums" title={t('admin.colLocs')}>
                        <MapPinIcon weight="bold" className="size-3.5" aria-label={t('admin.colLocs')} />
                        {org.locations.length}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums" title={t('admin.colUsers')}>
                        <UsersIcon weight="bold" className="size-3.5" aria-label={t('admin.colUsers')} />
                        {org.profiles.length}
                    </span>
                </span>
            ),
        },
        { key: 'locs', header: t('admin.colLocs'), align: 'right', width: 'w-20', hideOnMobile: true, card: 'skip', render: (org) => <span className="text-metric-sm dark:text-white">{org.locations.length}</span> },
        { key: 'users', header: t('admin.colUsers'), align: 'right', width: 'w-16 sm:w-20', card: 'skip', render: (org) => <span className="text-metric-sm dark:text-white">{org.profiles.length}</span> },
        { key: 'actions', header: '', align: 'right', width: 'w-20 sm:w-28', render: (org) => <div className="flex justify-end"><ActionButtons name={org.name} onEdit={() => onEdit(org)} onDelete={() => onDelete(org)} /></div> },
    ];

    return (
        <DataTable
            rows={items}
            rowKey={(org) => org.id}
            columns={columns}
            isLoading={isLoading}
            onRowClick={onOpen}
            mobileCards="lg"
            cardInset="pl-[2.625rem] sm:pl-[2.875rem]"
            emptyState={<EmptyState label={t('admin.nounOrganizations')} />}
        />
    );
}
