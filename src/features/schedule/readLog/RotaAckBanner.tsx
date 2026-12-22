import { useState } from 'react';
import { CheckIcon, ClipboardTextIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { Button } from '@shared/components/Button';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { monthLong } from '@shared/utils/date';
import { monthKeyOf, readState } from './rotaReadLog';
import { useAcknowledgeRota, useRotaReadStatus } from './useRotaReadLog';

/**
 * --- "I HAVE READ THE ROTA" BANNER ---
 * One compact line when this or next month's published rota is waiting for the
 * member's confirmation — or changed after they confirmed it. One tap confirms
 * (toast, no dialog); the line then disappears. Nothing to show = nothing rendered.
 */
export function RotaAckBanner({ className = 'mb-3' }: { className?: string }) {
    const { user } = useAuthContext();
    const t = useTranslation();
    const [now] = useState(() => new Date());
    const thisMonth = monthKeyOf(now);
    const nextMonth = monthKeyOf(now, 1);
    const cur = useRotaReadStatus(thisMonth, { enabled: !!user, onlyMe: true });
    const next = useRotaReadStatus(nextMonth, { enabled: !!user, onlyMe: true });
    const ack = useAcknowledgeRota();

    const pending = [
        { month: thisMonth, row: cur.data?.find((r) => r.user_id === user?.id) },
        { month: nextMonth, row: next.data?.find((r) => r.user_id === user?.id) },
    ].find((m) => m.row && readState(m.row) !== 'read');
    if (!user || !pending?.row) return null;

    const [y, m] = pending.month.split('-').map(Number);
    const month = monthLong(new Date(y, m - 1, 1));
    const changed = readState(pending.row) === 'stale';
    const Icon = changed ? WarningCircleIcon : ClipboardTextIcon;

    return (
        <div
            role="status"
            className={`glass flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl px-3 py-2 ring-1 ${changed ? 'ring-amber-500/30' : 'ring-emerald-500/25'} ${className}`}
        >
            <Icon weight="fill" className={`size-4 shrink-0 ${changed ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-300'}`} aria-hidden />
            {/* basis-48: on a phone the button wraps under the text instead of squeezing it into a narrow column */}
            <p className="min-w-0 flex-1 basis-48 text-meta text-ink dark:text-white">
                <span className="font-semibold">{t(changed ? 'rotaAck.changed' : 'rotaAck.published', { month })}</span>
                <span className="text-ink-soft dark:text-slate-400">{'\u00a0· '}{t(changed ? 'rotaAck.changedSub' : 'rotaAck.publishedSub')}</span>
            </p>
            <Button
                size="sm"
                variant="tonal"
                icon={CheckIcon}
                loading={ack.isPending}
                onClick={() => ack.mutate(pending.month)}
                className="ml-auto shrink-0"
            >
                {t('rotaAck.confirm')}
            </Button>
        </div>
    );
}
