import { useState, useEffect } from 'react';
import { RoleBadge } from '@shared/components/RoleBadge';
import { motion, AnimatePresence } from 'framer-motion';
import { BuildingsIcon, EnvelopeSimpleIcon } from '@phosphor-icons/react';
import type { Profile, User } from '@/shared/types';
import { getFullInitials } from '@/shared/utils/getInitials';
import { AvatarPhoto } from '@shared/avatars/AvatarPhoto';
import { DataTable, type Column } from '@/shared/components/DataTable';
import { can, canManageMember, RANK } from '@shared/auth/permissions';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { ActionButtons } from './ActionButtons';
import { EmptyState } from './AdminStateViews';
import { visibleEmail } from '@shared/utils/demoEmail';
import { isAgreement, type ContractType } from '@shared/labourLaw';

/** Small "A" badge with a tap/hover "Administrator" tooltip. */
function AdminBadgeWithTooltip() {
    const t = useTranslation();
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        if (isVisible) {
            const timer = setTimeout(() => setIsVisible(false), 2000);
            return () => clearTimeout(timer);
        }
    }, [isVisible]);

    return (
        <div className="relative flex items-center shrink-0">
            <button
                onMouseEnter={() => setIsVisible(true)}
                onMouseLeave={() => setIsVisible(false)}
                onClick={(e) => {
                    e.stopPropagation();
                    setIsVisible(!isVisible);
                }}
                aria-label={t('admin.administrator')}
                className="relative shrink-0 w-4 h-4 rounded bg-amber-400/10 border border-amber-500/20 flex items-center justify-center cursor-help transition-colors hover:bg-amber-500/20 after:absolute after:-inset-2 after:content-['']"
            >
                <span className="text-micro text-amber-600 dark:text-amber-400">A</span>
            </button>

            <AnimatePresence>
                {isVisible && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.8, y: 5 }}
                        animate={{ opacity: 1, scale: 1, y: -2 }}
                        exit={{ opacity: 0, scale: 0.8, y: 5 }}
                        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-micro rounded-md shadow-xl z-50 whitespace-nowrap pointer-events-none"
                    >
                        {t('admin.administrator')}
                        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900 dark:border-t-white" />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}


export type EmployeeRow = Profile & { organizationName?: string };

/** Wraps in the phone/tablet cards; truncates only in the lg+ table, where the other columns carry the rest. */
function EmployeeIdentity({ employee, isSelf, contract }: { employee: Profile; isSelf: boolean; contract?: ContractType }) {
    const t = useTranslation();
    return (
        <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40 border-2 border-white dark:border-white/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-micro shrink-0 overflow-hidden">
                <AvatarPhoto userId={employee.id}>{getFullInitials(employee.first_name, employee.last_name)}</AvatarPhoto>
            </div>
            <div className="min-w-0">
                <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                    <h3 className="text-body-strong dark:text-white min-w-0 break-words lg:truncate">
                        {employee.first_name} {employee.last_name}
                    </h3>
                    {employee.role.rank >= RANK.ADMIN && <AdminBadgeWithTooltip />}
                    {/* DPP / DPČ only: HPP is the default and would just add noise to every row. */}
                    {contract && isAgreement(contract) && (
                        <span
                            className="shrink-0 px-1.5 py-0.5 text-micro rounded bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300"
                            title={t(`contract.long.${contract}`)}
                        >
                            {t(`contract.short.${contract}`)}
                        </span>
                    )}
                    {isSelf && (
                        <span className="shrink-0 px-1.5 py-0.5 text-micro rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400">
                            {t('common.you')}
                        </span>
                    )}
                </div>
                <p className="text-micro text-emerald-600 dark:text-emerald-400 normal-case [overflow-wrap:anywhere] lg:truncate">@{employee.username}</p>
            </div>
        </div>
    );
}

/** "Invited, not accepted yet" — the invite can be sent again; unaccepted for 14 days it lapses. */
function PendingPill() {
    const t = useTranslation();
    return (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-100 px-1.5 py-px text-caption font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" title={t('admin.invitePendingHint')}>
            {t('admin.invitePending')}
        </span>
    );
}

export function EmployeesList({
    items,
    isLoading,
    currentUser,
    showOrganization = false,
    contractTypes,
    onView,
    onEdit,
    onDelete,
    onClearSearch,
    pendingInvites,
    onResend,
}: {
    items: EmployeeRow[];
    isLoading: boolean;
    currentUser: User | null;
    showOrganization?: boolean;
    /** userId → contract type; DPP / DPČ people get a small badge. */
    contractTypes?: ReadonlyMap<string, ContractType>;
    onView: (emp: EmployeeRow) => void;
    onEdit: (emp: Profile) => void;
    onDelete: (emp: Profile) => void;
    /** Clears the search + role filter (offered in the "nothing found" state). */
    onClearSearch?: () => void;
    /** Invited, not accepted yet (id → invited at): a badge + "send again". */
    pendingInvites?: ReadonlyMap<string, string>;
    onResend?: (emp: Profile) => void;
}) {
    const t = useTranslation();
    const manageable = (emp: Profile) => (currentUser ? canManageMember(currentUser, emp) : false);
    // Read-only viewers (e.g. Manager) can't manage anyone — drop the actions
    // column entirely so the Role badge sits flush right instead of leaving an
    // empty gutter.
    const anyManageable = items.some(manageable);
    // Removing someone is its own permission (delete-employee checks members:delete).
    const mayDelete = can(currentUser, 'members.delete');

    const columns: Column<EmployeeRow>[] = [
        { key: 'employee', header: t('admin.colEmployee'), render: (emp) => <EmployeeIdentity employee={emp} isSelf={emp.id === currentUser?.id} contract={contractTypes?.get(emp.id)} /> },
        {
            key: 'email',
            header: t('profile.field.email'),
            hideOnMobile: 'lg',
            className: 'truncate',
            render: (emp) => (
                <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-body text-gray-500 dark:text-gray-400">{visibleEmail(emp.email) ?? '—'}</span>
                    {pendingInvites?.has(emp.id) && <PendingPill />}
                </span>
            ),
            // Demo people have no real address: their card simply skips the line.
            cardRender: (emp) => {
                const email = visibleEmail(emp.email);
                return email ? (
                    <span className="inline-flex flex-wrap items-baseline gap-1.5">
                        <EnvelopeSimpleIcon weight="bold" className="size-3.5 shrink-0 translate-y-0.5" aria-label={t('profile.field.email')} />
                        <span className="[overflow-wrap:anywhere]">{email}</span>
                        {pendingInvites?.has(emp.id) && <PendingPill />}
                    </span>
                ) : null;
            },
        },
        ...(showOrganization
            ? [{
                key: 'org',
                header: t('profile.field.organization'),
                hideOnMobile: 'lg' as const,
                className: 'truncate',
                render: (emp: EmployeeRow) => <span className="text-body text-gray-500 dark:text-gray-400">{emp.organizationName ?? '—'}</span>,
                cardRender: (emp: EmployeeRow) => (
                    <span className="inline-flex items-baseline gap-1.5">
                        <BuildingsIcon weight="bold" className="size-3.5 shrink-0 translate-y-0.5" aria-label={t('profile.field.organization')} />
                        <span>{emp.organizationName ?? '—'}</span>
                    </span>
                ),
            }]
            : []),
        // Phone card shows it first (cardOrder): role, then e-mail and organization — no labels needed.
        { key: 'role', header: t('profile.field.role'), align: 'right', width: 'w-40', cardOrder: -1, render: (emp) => <RoleBadge profile={emp} />, cardRender: (emp) => <RoleBadge profile={emp} /> },
        ...(anyManageable
            ? [
                {
                    key: 'actions',
                    header: '',
                    align: 'right' as const,
                    // A third button ("send again") needs the room when anyone is pending.
                    width: items.some((e) => pendingInvites?.has(e.id)) ? 'w-28 sm:w-36' : 'w-20 sm:w-28',
                    render: (emp: Profile) =>
                        manageable(emp) ? (
                            <div className="flex justify-end">
                                <ActionButtons
                                    name={[emp.first_name, emp.last_name].filter(Boolean).join(' ') || emp.username}
                                    onEdit={() => onEdit(emp)}
                                    onDelete={mayDelete ? () => onDelete(emp) : undefined}
                                    onResend={onResend && pendingInvites?.has(emp.id) ? () => onResend(emp) : undefined}
                                />
                            </div>
                        ) : null,
                },
            ]
            : []),
    ];

    return (
        <DataTable
            rows={items}
            rowKey={(emp) => emp.id}
            columns={columns}
            isLoading={isLoading}
            emptyState={<EmptyState label={t('admin.nounEmployees')} onClear={onClearSearch} />}
            mobileCards="lg"
            cardInset="pl-[2.625rem] sm:pl-[2.875rem]"
            onRowClick={onView}
        />
    );
}
