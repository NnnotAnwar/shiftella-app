import { useRef, useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router-dom';
import { PaperPlaneTiltIcon, PlusIcon } from '@phosphor-icons/react';
import { adminService } from '@features/admin/adminService';
import { inviteErrorMessage } from '@features/admin/inviteErrors';
import { isValidEmail } from '@features/auth/authFlows';
import { suggestEmail } from '@features/auth/emailTypo';
import { useOrgRoles } from '@features/roles/useOrgRoles';
import { usePreferences, useTranslation } from '@shared/preferences/PreferencesContext';
import { BASE_LANGUAGE } from '@shared/i18n/translations';
import { Button } from '@shared/components/Button';
import { FormError } from '@shared/components/FormError';
import { Input } from '@shared/components/Input';
import { toast } from '@shared/toast/toastStore';
import type { User } from '@shared/types';
import { splitName } from './weekPlan';

interface Row {
    id: number;
    name: string;
    email: string;
    error?: string;
    sent?: boolean;
}

const MAX_ROWS = 10;

/** Step 2: colleagues by name and email, a few at once. Everyone starts with the lowest role (Employee). */
export function InviteStep({ user, onDone, onSkip }: { user: User; onDone: () => Promise<void>; onSkip: () => void }) {
    const t = useTranslation();
    const { language } = usePreferences();
    const { roles } = useOrgRoles(user.organization_id);
    const role = roles.length ? roles.reduce((low, r) => (r.sort < low.sort ? r : low)) : undefined;
    const nextId = useRef(2);
    const [rows, setRows] = useState<Row[]>([{ id: 0, name: '', email: '' }, { id: 1, name: '', email: '' }]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const patch = (id: number, p: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
    const waiting = rows.filter((r) => !r.sent);
    const filled = waiting.filter((r) => r.email.trim() !== '');

    const submit = async (e: SyntheticEvent) => {
        e.preventDefault();
        setError(null);
        // A name without an address would be dropped without a word.
        const bad = waiting.filter((r) => (r.email.trim() ? !isValidEmail(r.email) : r.name.trim() !== ''));
        if (bad.length > 0) {
            for (const r of bad) patch(r.id, { error: t('auth.emailInvalid') });
            return;
        }
        if (filled.length === 0) return setError(t('admin.inviteEmailRequired'));
        setBusy(true);
        let sent = 0;
        let failed = 0;
        const seen = new Set(rows.filter((r) => r.sent).map((r) => r.email.trim().toLowerCase()));
        // One after another: the mail server limits how fast invitations may go out.
        for (const r of filled) {
            const email = r.email.trim().toLowerCase();
            if (seen.has(email)) {
                patch(r.id, { sent: true });
                continue;
            }
            try {
                await adminService.inviteEmployee({
                    email,
                    organization_id: user.organization_id,
                    role: role?.base_role ?? 'Employee',
                    org_role_id: role?.id,
                    ...splitName(r.name),
                    language: BASE_LANGUAGE[language],
                });
                seen.add(email);
                sent++;
                patch(r.id, { sent: true, error: undefined });
            } catch (err) {
                failed++;
                patch(r.id, { error: inviteErrorMessage(err, t, t('admin.inviteSendError')) });
            }
        }
        if (sent > 0) toast(t('setup.invited', { count: sent }), 'success');
        // Someone who couldn't be invited stays on screen with the reason.
        if (failed === 0) await onDone();
        setBusy(false);
    };

    return (
        <form onSubmit={submit} noValidate className="space-y-3">
            <ul className="space-y-2">
                {waiting.map((r) => {
                    const suggestion = r.email && isValidEmail(r.email) ? suggestEmail(r.email) : null;
                    return (
                        <li key={r.id} className="space-y-1">
                            <div className="grid gap-1.5 sm:grid-cols-[2fr_3fr]">
                                <Input value={r.name} maxLength={120} onChange={(e) => patch(r.id, { name: e.target.value })} placeholder={t('setup.name')} aria-label={t('setup.name')} autoComplete="off" />
                                <Input
                                    type="email"
                                    value={r.email}
                                    invalid={!!r.error}
                                    aria-invalid={r.error ? true : undefined}
                                    aria-describedby={r.error ? `invite-error-${r.id}` : undefined}
                                    onChange={(e) => patch(r.id, { email: e.target.value, error: undefined })}
                                    placeholder={t('profile.field.email')}
                                    aria-label={t('profile.field.email')}
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    autoComplete="off"
                                />
                            </div>
                            {r.error && <p id={`invite-error-${r.id}`} role="alert" className="px-1 text-caption text-red-600 dark:text-red-400">{r.error}</p>}
                            {suggestion && !r.error && (
                                <p className="px-1 text-caption text-amber-700 dark:text-amber-300">
                                    {t('signup.emailSuggest')}{' '}
                                    <button type="button" onClick={() => patch(r.id, { email: suggestion })} className="font-semibold underline decoration-dotted underline-offset-2 [overflow-wrap:anywhere]">
                                        {suggestion}
                                    </button>
                                    ?
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {waiting.length < MAX_ROWS && (
                    <Button variant="ghost" size="sm" type="button" icon={PlusIcon} onClick={() => setRows((all) => [...all, { id: nextId.current++, name: '', email: '' }])}>
                        {t('setup.addRow')}
                    </Button>
                )}
                <Link to="/admin" className="py-2 text-caption font-semibold text-emerald-700 hover:underline dark:text-emerald-300">{t('setup.importLink')}</Link>
            </div>
            <FormError message={error} />
            <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" loading={busy} icon={PaperPlaneTiltIcon} wrap>{t('setup.sendInvites')}</Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={onSkip} wrap>{t('setup.inviteLater')}</Button>
            </div>
        </form>
    );
}
