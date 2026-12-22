import { BuildingsIcon, MapPinIcon } from '@phosphor-icons/react';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { ActionButtons } from './ActionButtons';
import { EmptyState } from './AdminStateViews';
import { NoLocationsHint } from '@features/locations/components/NoLocationsHint';

export interface LocationRow {
    id: string;
    name: string;
    code?: string | null;
    organization_id: string;
    organizationName: string;
}

function LocationIdentity({ loc }: { loc: LocationRow }) {
    return (
        <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 flex items-center justify-center shrink-0">
                <MapPinIcon className="w-4 h-4 sm:w-5 sm:h-5" weight="bold" />
            </div>
            <div className="min-w-0">
                <h3 className="text-body-strong dark:text-white break-words lg:truncate">{loc.name}</h3>
            </div>
        </div>
    );
}

export function LocationsList({
    items,
    isLoading,
    canManage,
    showOrganization = false,
    searching = false,
    onClearSearch,
    onAdd,
    onEdit,
    onDelete,
}: {
    items: LocationRow[];
    isLoading: boolean;
    canManage: boolean;
    /** Superadmin browsing several orgs; otherwise it's always your own org. */
    showOrganization?: boolean;
    /** A search is active: "nothing found" rather than "add your first". */
    searching?: boolean;
    /** Clears the search (offered in the "nothing found" state). */
    onClearSearch?: () => void;
    /** Opens the new-location form (with the plan check) from the empty state. */
    onAdd?: () => void;
    onEdit: (loc: LocationRow) => void;
    onDelete: (loc: LocationRow) => void;
}) {
    const t = useTranslation();
    const columns: Column<LocationRow>[] = [
        { key: 'loc', header: t('admin.colLocation'), render: (loc) => <LocationIdentity loc={loc} /> },
        ...(showOrganization
            ? [{
                key: 'org',
                header: t('profile.field.organization'),
                hideOnMobile: 'lg' as const,
                className: 'lg:truncate',
                render: (loc: LocationRow) => <span className="text-body text-gray-500 dark:text-gray-400">{loc.organizationName}</span>,
                cardRender: (loc: LocationRow) => (
                    <span className="inline-flex items-baseline gap-1.5">
                        <BuildingsIcon weight="bold" className="size-3.5 shrink-0 translate-y-0.5" aria-label={t('profile.field.organization')} />
                        <span>{loc.organizationName}</span>
                    </span>
                ),
            }]
            : []),
        { key: 'id', header: t('admin.colId'), align: 'right', width: 'w-28', hideOnMobile: true, render: (loc) => <span className="text-micro tracking-normal text-gray-400 normal-case whitespace-nowrap">{loc.id.slice(0, 8)}</span>, cardRender: (loc) => <span className="text-caption tabular-nums text-gray-400">ID {loc.id.slice(0, 8)}</span> },
        ...(canManage
            ? [{ key: 'actions', header: '', align: 'right' as const, width: 'w-20 sm:w-28', render: (loc: LocationRow) => <div className="flex justify-end"><ActionButtons name={loc.name} onEdit={() => onEdit(loc)} onDelete={() => onDelete(loc)} /></div> }]
            : []),
    ];

    return (
        <DataTable
            rows={items}
            rowKey={(loc) => loc.id}
            columns={columns}
            isLoading={isLoading}
            emptyState={searching ? <EmptyState label={t('admin.nounLocations')} onClear={onClearSearch} /> : <NoLocationsHint onAdd={onAdd} />}
            mobileCards="lg"
            cardInset="pl-[2.625rem] sm:pl-[2.875rem]"
        />
    );
}
