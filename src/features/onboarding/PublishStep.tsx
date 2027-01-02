import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MegaphoneSimpleIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { buttonClass } from '@shared/components/buttonStyles';
import { FormError } from '@shared/components/FormError';
import { userError } from '@shared/utils/userError';
import type { User } from '@shared/types';
import { setupService } from './setupService';

/** Step 4: the drafts go out to the team, or a look at them in the rota first. */
export function PublishStep({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
    const t = useTranslation();
    const months = useQuery({ queryKey: ['getting-started', user.organization_id, 'draft-months'], queryFn: () => setupService.draftMonths(user.organization_id) });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const publish = async () => {
        setBusy(true);
        setError(null);
        try {
            await setupService.publishDrafts(user.organization_id);
            await onDone();
        } catch (err) {
            setError(userError(err, t));
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            <FormError message={error} />
            <div className="flex flex-col gap-2 sm:flex-row">
                <Button onClick={publish} loading={busy} icon={MegaphoneSimpleIcon} >{t('schedule.publishOne')}</Button>
                <Link to={months.data?.[0] ? `/schedule?month=${months.data[0]}` : '/schedule'} className={buttonClass({ variant: 'secondary' })}>
                    {t('setup.checkFirst')}
                </Link>
            </div>
        </div>
    );
}
