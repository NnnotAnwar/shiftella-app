import { useState, type SyntheticEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightIcon, StorefrontIcon } from '@phosphor-icons/react';
import { adminService } from '@features/admin/adminService';
import { locationSettingsService } from '@features/locations/settings/locationSettingsService';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { FormError } from '@shared/components/FormError';
import { Input } from '@shared/components/Input';
import { TimePicker } from '@shared/components/TimePicker';
import { toast } from '@shared/toast/toastStore';
import { userError } from '@shared/utils/userError';
import type { User } from '@shared/types';
import { setupService } from './setupService';

/** Step 1: the place, already named after the organization, and its opening hours. */
export function LocationStep({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
    const t = useTranslation();
    const org = useQuery({ queryKey: ['org-name', user.organization_id], queryFn: () => setupService.organizationName(user.organization_id) });
    // null = untouched: shows the organization's name until the owner types their own.
    const [typed, setTyped] = useState<string | null>(null);
    const name = typed ?? org.data ?? '';
    const [open, setOpen] = useState('08:00');
    const [close, setClose] = useState('18:00');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (e: SyntheticEvent) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return setError(t('admin.locationNameRequired'));
        if (open === close) return setError(t('setup.sameTimes'));
        setBusy(true);
        setError(null);
        try {
            const id = await adminService.createLocation({ organization_id: user.organization_id, name: trimmed });
            // The place exists now; hours that failed to save must not make the owner add it twice.
            await locationSettingsService
                .save(user, { location_id: id, organization_id: user.organization_id, open_time: open, close_time: close })
                .catch(() => toast(t('locset.error'), 'error'));
            await onDone();
        } catch (err) {
            setError(userError(err, t, 'admin.locationSaveError'));
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1.5">
                <span className="block text-caption text-pretty font-semibold text-ink-soft dark:text-slate-400">{t('setup.placeName')}</span>
                <Input icon={StorefrontIcon} value={name} maxLength={80} onChange={(e) => setTyped(e.target.value)} placeholder={t('admin.ph.locationName')} />
            </label>
            <div className="space-y-1.5">
                <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{t('locset.hours')}</p>
                <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1"><TimePicker value={open} onChange={setOpen} aria-label={t('locset.open')} /></div>
                    <span aria-hidden className="text-ink-soft dark:text-slate-400">–</span>
                    <div className="min-w-0 flex-1"><TimePicker value={close} onChange={setClose} aria-label={t('locset.close')} /></div>
                </div>
            </div>
            <FormError message={error} />
            <Button type="submit" loading={busy} icon={ArrowRightIcon} className="max-sm:w-full">{t('setup.saveNext')}</Button>
        </form>
    );
}
