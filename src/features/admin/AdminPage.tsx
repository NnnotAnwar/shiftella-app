import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BuildingsIcon,
    MapPinIcon,
    UsersIcon,
    PlusIcon,
    PaperPlaneTiltIcon,
    IdentificationBadgeIcon,
    FileArrowUpIcon,
    UsersThreeIcon,
} from '@phosphor-icons/react';
import { SearchInput } from '@shared/components/SearchInput';
import { Select } from '@shared/components/Select';
import { Button } from '@shared/components/Button';
import { PageHeader } from '@shared/components/PageHeader';
import { EmptyState } from '@shared/components/EmptyState';
import type { Organization, Profile } from '@/shared/types';

import { useAuthContext } from '@/features/auth/AuthContext';
import { AdminProvider, useAdminContext } from './AdminContext';
import { adminService } from './adminService';
import { inviteErrorMessage } from './inviteErrors';
import { BASE_LANGUAGE } from '@shared/i18n/translations';
import { toast } from '@shared/toast/toastStore';
import { can, canManageEmployees, canManageLocations } from '@shared/auth/permissions';
import { RolesPanel } from '@features/roles/RolesPanel';
import { useEntitlements, useUpgradeNudge } from '@features/billing/useBilling';
import { UpgradeGate } from '@features/billing/UpgradeGate';
import { usePreferences, useTranslation } from '@shared/preferences/PreferencesContext';
import { ConfirmDialog } from './components/Modal';
import { OrganizationForm } from './components/OrganizationForm';
import { LocationForm, type LocationEditTarget } from './components/LocationForm';
import { EmployeeForm } from './components/EmployeeForm';
import { InviteEmployeeForm } from './components/InviteEmployeeForm';
import { ImportMembersModal } from './import/ImportMembersModal';
import { StatCard, ErrorState } from './components/AdminStateViews';
import { OrganizationsList } from './components/OrganizationsList';
import { LocationsList, type LocationRow } from './components/LocationsList';
import { EmployeesList, type EmployeeRow } from './components/EmployeesList';
import { EmployeeProfileModal } from '@features/profile/components/EmployeeProfileModal';
import { orgOptions } from './orgScope';
import { useOrgLabel } from '@features/orgView/useOrgList';
import { RoleFilter, matchesRole } from '@features/roles/RoleFilter';
import { useSwitchOrg } from '@features/orgView/useSwitchOrg';
import { homeOrgId } from '@shared/types';
import { useContractTypes } from '@features/leave/contractTypes';

type TabType = 'employees' | 'locations' | 'organizations' | 'roles';

type ModalState =
    | { kind: 'org-form'; org?: Organization }
    | { kind: 'loc-form'; loc?: LocationEditTarget }
    | { kind: 'emp-form'; emp: Profile }
    | { kind: 'emp-profile'; emp: EmployeeRow }
    | { kind: 'invite-emp' }
    | { kind: 'import-emp' }
    | { kind: 'delete'; entity: TabType; id: string; label: string }
    | null;

/**
 * --- ADMIN PAGE ---
 * Entry point: provides admin state to the panel below it. The presentational
 * pieces (lists, stat cards, state views, action buttons) live in ./components.
 */
export function AdminPage() {
    return (
        <AdminProvider>
            <AdminPanel />
        </AdminProvider>
    );
}

function AdminPanel() {
    const {
        adminData,
        isLoading,
        error,
        isSuperAdmin,
        deleteOrganization,
        deleteLocation,
        deleteEmployee,
    } = useAdminContext();
    const { user } = useAuthContext();
    const t = useTranslation();

    // Admin (rank >= 30) capability.
    const canManageEmp = user ? canManageEmployees(user) : false;
    const canManageLoc = user ? canManageLocations(user) : false;
    // Head Admin (and Superadmin) define the organization's roles.
    const canManageRoles = can(user, 'roles.view');
    // DPP / DPČ badges in the member list.
    const contractTypes = useContractTypes();
    // Invited, not accepted yet: a badge + "send again" (invite-employee re-sends).
    const pendingQ = useQuery({
        queryKey: ['pending-invites', user?.organization_id ?? 'anon'],
        queryFn: () => adminService.pendingInvites(),
        enabled: !!user && canManageEmp,
    });
    const { language } = usePreferences();
    const resendInvite = async (emp: Profile) => {
        try {
            await adminService.inviteEmployee({
                email: emp.email,
                organization_id: emp.organization_id,
                role: emp.role.name,
                org_role_id: emp.org_role_id ?? undefined,
                first_name: emp.first_name,
                last_name: emp.last_name,
                // E-mails exist in cs/en only (sk → cs, uk → en).
                language: BASE_LANGUAGE[language],
            });
            toast(t('admin.inviteResent', { email: emp.email }), 'success');
            void pendingQ.refetch();
        } catch (err) {
            toast(inviteErrorMessage(err, t, t('admin.inviteSendError')), 'error');
        }
    };

    // `?tab=locations` (e.g. from the Home setup checklist) opens that tab;
    // `&new=1` also opens the new-location form (first-location prompts).
    const [params, setParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState<TabType>(() => {
        const q = params.get('tab');
        return q === 'locations' || q === 'organizations' || q === 'roles' ? q : 'employees';
    });
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const clearSearch = () => {
        setSearchQuery('');
        setRoleFilter('');
    };
    const [modal, setModal] = useState<ModalState>(() =>
        params.get('tab') === 'locations' && params.get('new') === '1' && canManageLoc ? { kind: 'loc-form' } : null,
    );
    // Drop `new=1` once used, so a reload or Back doesn't reopen the form.
    useEffect(() => {
        if (!params.has('new')) return;
        const next = new URLSearchParams(params);
        next.delete('new');
        setParams(next, { replace: true });
    }, [params, setParams]);
    // Superadmin: the whole app works inside one organization (their own by
    // default); the picker below switches it app-wide.
    const { switchTo, pending: switchingOrg } = useSwitchOrg();

    const tabs = [
        { id: 'employees', label: t('admin.tabEmployees'), icon: UsersIcon },
        { id: 'locations', label: t('admin.tabLocations'), icon: MapPinIcon },
        ...(canManageRoles ? [{ id: 'roles', label: t('roles.tab'), icon: IdentificationBadgeIcon }] : []),
        ...(isSuperAdmin ? [{ id: 'organizations', label: t('admin.tabOrganizations'), icon: BuildingsIcon }] : []),
    ] as const;

    // Guard against showing a tab the user may not access (e.g. if their role
    // changes mid-session) without a setState-in-effect round trip.
    const safeTab: TabType =
        (activeTab === 'organizations' && !isSuperAdmin) || (activeTab === 'roles' && !canManageRoles) ? 'employees' : activeTab;

    // --- Derived, flattened + searched collections ---
    const query = searchQuery.trim().toLowerCase();

    // The org the app works in (a Superadmin's picked org, everyone else's own).
    const activeOrgId = user?.organization_id;
    const scopedData = useMemo(() => (adminData ?? []).filter((o) => o.id === activeOrgId), [adminData, activeOrgId]);
    const orgLabel = useOrgLabel();
    const pickerOrgs = useMemo(() => orgOptions(adminData ?? [], user ? homeOrgId(user) : null), [adminData, user]);
    // New invites/locations/imports go to the org being worked in.
    const targetOrgId = activeOrgId ?? undefined;
    const openOrg = (org: Organization) => {
        setSearchQuery('');
        setActiveTab('employees');
        void switchTo(org.id);
    };

    const locations = useMemo<LocationRow[]>(() => {
        const all =
            scopedData.flatMap((org) =>
                org.locations
                    .filter((loc) => !loc.archived_at) // archived locations are hidden
                    .map((loc) => ({
                        id: loc.id,
                        name: loc.name,
                        code: loc.code ?? null,
                        organization_id: loc.organization_id,
                        organizationName: org.name,
                    })),
            );
        if (!query) return all;
        return all.filter((l) => `${l.name} ${l.organizationName}`.toLowerCase().includes(query));
    }, [scopedData, query]);

    const employees = useMemo<EmployeeRow[]>(() => {
        const all = scopedData
            .flatMap((org) => org.profiles.map((p) => ({ ...p, organizationName: org.name })))
            .filter((p) => matchesRole(p, roleFilter));
        if (!query) return all;
        return all.filter((e) =>
            `${e.first_name ?? ''} ${e.last_name ?? ''} ${e.email} ${e.username} ${e.role.name} ${e.org_role?.name ?? ''} ${e.organizationName}`
                .toLowerCase()
                .includes(query),
        );
    }, [scopedData, query, roleFilter]);

    const organizations = useMemo<Organization[]>(() => {
        const all = adminData ?? [];
        if (!query) return all;
        return all.filter((o) => `${o.name} ${o.slug ?? ''}`.toLowerCase().includes(query));
    }, [adminData, query]);

    // Plan limits (billing): Free 5 members / 1 location, Team 15 / 3. The
    // database refuses the next one too; here the button explains instead.
    const ent = useEntitlements();
    const nudge = useUpgradeNudge();
    const handleAdd = () => {
        if (safeTab === 'organizations') setModal({ kind: 'org-form' });
        else if (safeTab === 'locations') {
            if (ent.canAdd('locations')) setModal({ kind: 'loc-form' });
            else nudge('locations');
        } else if (ent.canAdd('members')) setModal({ kind: 'invite-emp' });
        else nudge('members');
    };
    const handleImport = () => {
        if (ent.canAdd('members')) setModal({ kind: 'import-emp' });
        else nudge('members');
    };

    // Archiving a location: say how many planned shifts there are still ahead —
    // they stay on the rota (under the archived name) until someone moves them.
    const archivingId = modal?.kind === 'delete' && modal.entity === 'locations' ? modal.id : null;
    const upcomingAtLocation = useQuery({
        queryKey: ['admin', 'location-upcoming', archivingId],
        queryFn: () => adminService.upcomingPlannedShiftsAtLocation(archivingId!),
        enabled: !!archivingId,
    });
    const upcomingCount = archivingId ? (upcomingAtLocation.data ?? 0) : 0;

    const confirmDelete = async () => {
        if (modal?.kind !== 'delete') return;
        if (modal.entity === 'organizations') await deleteOrganization(modal.id);
        else if (modal.entity === 'locations') await deleteLocation(modal.id);
        else await deleteEmployee(modal.id);
    };

    const orgCount = adminData?.length ?? 0;
    // Counts follow the org scope, so they match the list underneath.
    const locCount = scopedData.reduce((n, o) => n + o.locations.filter((l) => !l.archived_at).length, 0);
    const empCount = scopedData.reduce((n, o) => n + o.profiles.length, 0);
    const showOrgPicker = isSuperAdmin && safeTab !== 'organizations' && pickerOrgs.length > 1;

    // Capability flags drive what the current user can do (mirrors RLS).
    const canAdd =
        safeTab === 'employees'
            ? canManageEmp
            : safeTab === 'locations'
                ? canManageLoc
                : safeTab === 'organizations'
                    ? isSuperAdmin
                    : false;

    return (
        <div className="space-y-4 px-1 pb-10">
            {/* --- HEADER --- */}
            <PageHeader
                eyebrow={t('admin.systemInfra')}
                title={t('nav.team')}
                description={isSuperAdmin ? t('admin.fullAccess') : t('admin.managingOrg')}
                actions={
                    canAdd && (
                        <div className="flex items-center gap-2">
                            {safeTab === 'employees' && (
                                <Button size="sm" variant="secondary" icon={FileArrowUpIcon} onClick={handleImport} title={t('import.title')} aria-label={t('import.title')}>
                                    {/* Icon-only on phones so it sits beside "Invite" without overflowing. */}
                                    <span className="hidden sm:inline">{t('import.button')}</span>
                                </Button>
                            )}
                            <Button
                                size="sm"
                                icon={safeTab === 'employees' ? PaperPlaneTiltIcon : PlusIcon}
                                onClick={handleAdd}
                            >
                                {safeTab === 'employees' ? t('admin.inviteEmployee') : safeTab === 'locations' ? t('admin.addLocation') : t('admin.addOrganization')}
                            </Button>
                        </div>
                    )
                }
            />

            {/* --- STATS --- */}
            <div className={`grid gap-2 sm:gap-3 ${isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <StatCard icon={UsersIcon} label={t('admin.tabEmployees')} value={empCount} accent="emerald" />
                <StatCard icon={MapPinIcon} label={t('admin.tabLocations')} value={locCount} accent="blue" />
                {isSuperAdmin && <StatCard icon={BuildingsIcon} label={t('admin.tabOrganizations')} value={orgCount} accent="violet" />}
            </div>

            {/* --- TABS & SEARCH --- */}
            {/* Tabs + (org picker) + search: one row only from xl (the sidebar eats ~260px), so the Superadmin's
                extra picker never squeezes the tab labels on tablet widths. */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3">
                <div className="segmented w-full xl:w-auto overflow-x-auto scrollbar-hide whitespace-nowrap">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as TabType)}
                                className={`relative flex items-center justify-center gap-1.5 flex-1 xl:flex-none px-3 rounded-[9px] text-meta font-semibold transition-all z-10 h-8 ${isActive
                                        ? 'text-ink dark:text-white'
                                        : 'text-ink-soft hover:text-ink dark:text-slate-400 dark:hover:text-white'
                                    }`}
                            >
                                {isActive && (
                                    <motion.div
                                        layoutId="admin-active-tab"
                                        className="segment-active absolute inset-0 rounded-[9px]"
                                        initial={false}
                                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                                    />
                                )}
                                <tab.icon weight={isActive ? 'fill' : 'bold'} className={`size-4 relative z-10 ${isActive ? 'text-emerald-600 dark:text-emerald-300' : ''}`} />
                                {/* Labels on phones too (three bare icons left newcomers guessing); only
                                    the Superadmin's fourth tab pushes them back to icon-only. */}
                                <span className={`relative z-10 ${tabs.length > 3 ? 'hidden sm:block' : ''}`}>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>

                {safeTab !== 'roles' && (
                    // Phones: picker and search each get a full row, so a long
                    // organization name is shown whole instead of cut off.
                    <div className="flex w-full xl:w-auto flex-col sm:flex-row sm:items-center gap-2">
                        {showOrgPicker && (
                            <div className="w-full sm:w-auto sm:max-w-[18rem]">
                                <Select
                                    size="sm"
                                    wrap
                                    value={activeOrgId ?? ''}
                                    disabled={switchingOrg}
                                    onChange={(e) => void switchTo(e.target.value)}
                                    aria-label={t('admin.orgScopeLabel')}
                                >
                                    {pickerOrgs.map((o) => (
                                        <option key={o.id} value={o.id}>
                                            {orgLabel(o)}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                        )}
                        {safeTab === 'employees' && (
                            <RoleFilter
                                organizationId={activeOrgId}
                                value={roleFilter}
                                onChange={setRoleFilter}
                                className="w-full sm:w-auto sm:max-w-[14rem]"
                            />
                        )}
                        <SearchInput
                            value={searchQuery}
                            onChange={setSearchQuery}
                            placeholder={t('admin.search', { what: safeTab === 'employees' ? t('admin.nounEmployees') : safeTab === 'locations' ? t('admin.nounLocations') : t('admin.nounOrganizations') })}
                            className="w-full sm:flex-1 xl:flex-none xl:w-64 min-w-0"
                        />
                    </div>
                )}
            </div>

            {/* --- CONTENT AREA --- */}
            <div className="mt-2">
                {error ? (
                    <ErrorState message={error} />
                ) : (
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={safeTab}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-2"
                        >
                            {safeTab === 'organizations' && (
                                <OrganizationsList
                                    items={organizations}
                                    isLoading={isLoading}
                                    onOpen={openOrg}
                                    onEdit={(org) => setModal({ kind: 'org-form', org })}
                                    onDelete={(org) =>
                                        setModal({ kind: 'delete', entity: 'organizations', id: org.id, label: org.name })
                                    }
                                />
                            )}
                            {safeTab === 'locations' && (
                                <LocationsList
                                    items={locations}
                                    isLoading={isLoading}
                                    canManage={canManageLoc}
                                    showOrganization={false}
                                    searching={!!query}
                                    onClearSearch={clearSearch}
                                    onAdd={handleAdd}
                                    onEdit={(loc) => setModal({ kind: 'loc-form', loc })}
                                    onDelete={(loc) =>
                                        setModal({ kind: 'delete', entity: 'locations', id: loc.id, label: loc.name })
                                    }
                                />
                            )}
                            {safeTab === 'roles' && user && (
                                <UpgradeGate feature="customRoles">
                                    <RolesPanel organizationId={user.organization_id} />
                                </UpgradeGate>
                            )}
                            {safeTab === 'employees' && (
                                <EmployeesList
                                    items={employees}
                                    isLoading={isLoading}
                                    currentUser={user}
                                    showOrganization={false}
                                    contractTypes={contractTypes}
                                    onView={(emp) => setModal({ kind: 'emp-profile', emp })}
                                    onEdit={(emp) => setModal({ kind: 'emp-form', emp })}
                                    onDelete={(emp) =>
                                        setModal({
                                            kind: 'delete',
                                            entity: 'employees',
                                            id: emp.id,
                                            label: `${emp.first_name ?? ''} ${emp.last_name ?? ''}`.trim() || emp.username,
                                        })
                                    }
                                    onClearSearch={clearSearch}
                                    pendingInvites={pendingQ.data}
                                    onResend={canManageEmp ? (emp) => void resendInvite(emp) : undefined}
                                />
                            )}
                            {/* A brand-new organization: the owner is the only person — say what's next. */}
                            {safeTab === 'employees' && canManageEmp && !isLoading && !query && !roleFilter && employees.length === 1 && employees[0].id === user?.id && (
                                <EmptyState
                                    icon={UsersThreeIcon}
                                    title={t('admin.onlyYou')}
                                    hint={t('admin.onlyYouHint')}
                                    action={
                                        <>
                                            <Button size="sm" icon={PaperPlaneTiltIcon} onClick={handleAdd}>
                                                {t('admin.inviteEmployee')}
                                            </Button>
                                            <Button size="sm" variant="secondary" icon={FileArrowUpIcon} onClick={handleImport}>
                                                {t('import.button')}
                                            </Button>
                                        </>
                                    }
                                />
                            )}
                        </motion.div>
                    </AnimatePresence>
                )}
            </div>

            {/* --- MODALS --- */}
            <AnimatePresence>
                {modal?.kind === 'org-form' && <OrganizationForm key={modal.org?.id ?? 'new-org'} org={modal.org} onClose={() => setModal(null)} />}
                {modal?.kind === 'loc-form' && <LocationForm key={modal.loc?.id ?? 'new-loc'} location={modal.loc} defaultOrgId={targetOrgId} onClose={() => setModal(null)} />}
                {modal?.kind === 'emp-form' && <EmployeeForm key={modal.emp.id} employee={modal.emp} onClose={() => setModal(null)} />}
                {modal?.kind === 'emp-profile' && (
                    <EmployeeProfileModal
                        employee={modal.emp}
                        organizationName={modal.emp.organizationName}
                        showOrganization={isSuperAdmin}
                        isSelf={modal.emp.id === user?.id}
                        onClose={() => setModal(null)}
                    />
                )}
                {modal?.kind === 'invite-emp' && <InviteEmployeeForm defaultOrgId={targetOrgId} onClose={() => setModal(null)} />}
                {modal?.kind === 'import-emp' && <ImportMembersModal defaultOrgId={targetOrgId} onClose={() => setModal(null)} />}
                {modal?.kind === 'delete' && (
                    <ConfirmDialog
                        title={t('admin.confirmDeletionTitle')}
                        message={t('admin.confirmDeletionMessage', { label: modal.label })}
                        detail={upcomingCount > 0 ? t('admin.locationArchiveUpcoming', { n: upcomingCount }) : undefined}
                        onConfirm={confirmDelete}
                        onClose={() => setModal(null)}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
