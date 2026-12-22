import { useState } from 'react';
import { ClockIcon } from '@phosphor-icons/react';
import { Modal } from './Modal';
import { Field, TextInput, SelectInput, FormError, FormActions } from './FormControls';
import { useAdminContext } from '../AdminContext';
import { adminService } from '../adminService';
import { useAuthContext } from '@/features/auth/AuthContext';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { useLocationSettings } from '@features/locations/settings/useLocationSettings';
import { KioskDevicesPanel } from '@features/kiosk/KioskDevicesPanel';
import { VenueNetworkSettings } from '@features/locations/venueNetwork/VenueNetworkSettings';
import { useEntitlements } from '@features/billing/useBilling';
import { can } from '@shared/auth/permissions';
import { userError } from '@shared/utils/userError';
import { locationFormError } from '../locationRules';

export interface LocationEditTarget {
    id: string;
    name: string;
    organization_id: string;
    code?: string | null;
}

/**
 * Create or edit a location.
 * Superadmins choose which organization the location belongs to when creating;
 * regular admins always create inside their own organization.
 * When editing, the location's opening hours are set here too — they live in
 * `location_settings`, keyed by the location. The rota uses them as the default
 * shift time and flags shifts planned outside them. (Breaks follow Czech law —
 * see calculateNetHours — so there is no per-location break setting.)
 */
/** `defaultOrgId`: for a new location, the organization the Superadmin is browsing (else their own). */
export function LocationForm({ location, onClose, defaultOrgId }: { location?: LocationEditTarget; onClose: () => void; defaultOrgId?: string }) {
    const { adminData, isSuperAdmin, createLocation, updateLocation } = useAdminContext();
    const { user } = useAuthContext();
    const t = useTranslation();
    const ent = useEntitlements();
    const isEdit = Boolean(location);
    // Kiosk tablets for this location: Locations "change" + a plan with timesheets (Team+).
    const showKiosk = isEdit && !!user && can(user, 'locations.manage') && ent.can('attendanceControl') && location?.organization_id === user.organization_id;

    const [name, setName] = useState(location?.name ?? '');
    const [code, setCode] = useState(location?.code ?? '');
    const [organizationId, setOrganizationId] = useState(
        location?.organization_id || defaultOrgId || user?.organization_id || adminData?.[0]?.id || '',
    );
    const settings = useLocationSettings(user);
    const current = location ? settings.byLocation.get(location.id) : undefined;
    const [openTime, setOpenTime] = useState(current?.open_time?.slice(0, 5) ?? '');
    const [closeTime, setCloseTime] = useState(current?.close_time?.slice(0, 5) ?? '');
    // The settings query may still be loading when the form opens — seed the
    // fields once it lands (adjust-during-render, no effect needed).
    const [seeded, setSeeded] = useState(!settings.list.isLoading);
    if (!seeded && !settings.list.isLoading) {
        setSeeded(true);
        setOpenTime(current?.open_time?.slice(0, 5) ?? '');
        setCloseTime(current?.close_time?.slice(0, 5) ?? '');
    }
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Superadmins can pick the organization — both when creating and when moving
    // an existing location to another org.
    const showOrgSelect = isSuperAdmin && (adminData?.length ?? 0) > 1;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) return setError(t('admin.locationNameRequired'));
        if (!organizationId) return setError(t('admin.locationOrgRequired'));
        // Before anything is written: half-set hours / a letter another location uses.
        const invalid = locationFormError({
            openTime: isEdit ? openTime : '',
            closeTime: isEdit ? closeTime : '',
            code,
            locationId: location?.id,
            siblings: adminData?.find((o) => o.id === organizationId)?.locations ?? [],
        });
        if (invalid) return setError(t(invalid));

        setIsBusy(true);
        setError(null);
        try {
            if (isEdit && location) {
                // Moving a location to another org while someone is clocked in
                // there leaves their shift stranded in the old org (shows up as
                // "Unknown Location"). Block it until the shift is ended.
                const orgChanged = isSuperAdmin && organizationId !== location.organization_id;
                if (orgChanged && (await adminService.hasActiveShiftsAtLocation(location.id))) {
                    setError(t('admin.locationActiveShiftBlock'));
                    setIsBusy(false);
                    return;
                }
                await updateLocation(location.id, {
                    name: trimmedName,
                    code: code.trim() || null,
                    ...(isSuperAdmin ? { organization_id: organizationId } : {}),
                });
                const changed =
                    openTime !== (current?.open_time?.slice(0, 5) ?? '') ||
                    closeTime !== (current?.close_time?.slice(0, 5) ?? '');
                if (changed) {
                    await settings.save.mutateAsync({
                        location_id: location.id,
                        // The location's own org (a Superadmin may have just moved it).
                        organization_id: organizationId,
                        open_time: openTime || null,
                        close_time: closeTime || null,
                    });
                }
            } else {
                await createLocation({ organization_id: organizationId, name: trimmedName, code: code.trim() || null });
            }
            onClose();
        } catch (err) {
            setError(userError(err, t, 'admin.locationSaveError'));
            setIsBusy(false);
        }
    };

    return (
        <Modal title={isEdit ? t('admin.locationEditTitle') : t('admin.locationNewTitle')} subtitle={t('admin.workplace')} onClose={onClose}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <Field label={t('admin.fieldName')}>
                    <TextInput
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('admin.ph.locationName')}
                        autoFocus
                    />
                </Field>

                {/* Short rota letter, e.g. "D" — shown in grid cells instead of a checkmark. */}
                <Field label={t('admin.fieldCode')}>
                    <TextInput
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 2))}
                        placeholder="D"
                        maxLength={2}
                    />
                    <p className="mt-1 text-caption text-pretty text-ink-soft dark:text-slate-400">{t('admin.codeHint')}</p>
                </Field>

                {/* Operations — only once the location exists (settings are keyed by it). */}
                {isEdit && (
                    <div className="space-y-2 rounded-xl bg-white/55 p-3 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                        <p className="text-eyebrow text-ink-soft dark:text-slate-400">{t('locset.hours')}</p>
                        {/* iOS Safari gives time inputs a wide built-in minimum (~190 px) that CSS can't
                            shrink, so two of them side by side overlapped on phones. Each column is at
                            least 12.5rem: side by side where that fits, one under the other on phones. */}
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(12.5rem,1fr))] gap-2">
                            <Field label={t('locset.open')}>
                                <TimeField value={openTime} onChange={setOpenTime} />
                            </Field>
                            <Field label={t('locset.close')}>
                                <TimeField value={closeTime} onChange={setCloseTime} />
                            </Field>
                        </div>
                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('locset.hint')}</p>
                    </div>
                )}

                {/* Venue network (clock-in on the venue Wi-Fi) — attendance is a Team feature. */}
                {isEdit && location && user && can(user, 'locations.manage') && ent.can('attendanceControl') && (
                    <VenueNetworkSettings
                        locationId={location.id}
                        organizationId={location.organization_id}
                        checkOn={!!current?.network_check}
                    />
                )}

                {showKiosk && location && <KioskDevicesPanel locationId={location.id} />}

                {showOrgSelect && (
                    <Field label={t('profile.field.organization')}>
                        <SelectInput value={organizationId} onChange={(e) => setOrganizationId(e.target.value)}>
                            {adminData?.map((org) => (
                                <option key={org.id} value={org.id}>
                                    {org.name}
                                </option>
                            ))}
                        </SelectInput>
                    </Field>
                )}

                <FormError message={error} />
                <FormActions onCancel={onClose} isBusy={isBusy} submitLabel={isEdit ? t('common.save') : t('common.create')} />
            </form>
        </Modal>
    );
}

// iPhone / iPad Safari (and the iOS app): an empty time field is drawn blank — no "--:--" and no clock
// icon like other browsers — so it looked broken. There we draw both ourselves.
const IS_IOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

function TimeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    const input = <TextInput type="time" value={value} onChange={(e) => onChange(e.target.value)} className={IS_IOS ? 'pr-9' : ''} />;
    if (!IS_IOS) return input;
    return (
        <div className="relative">
            {input}
            {!value && (
                <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium tabular-nums text-ink-soft/70 dark:text-slate-500">
                    --:--
                </span>
            )}
            <ClockIcon aria-hidden weight="bold" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft/70 dark:text-slate-400" />
        </div>
    );
}
