import { MagnifyingGlassIcon, XIcon, type Icon } from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { EmptyState as SharedEmptyState } from '@shared/components/EmptyState';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/** Small presentational helpers shared across the admin panel. */

const STAT_ACCENTS: Record<string, string> = {
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    blue: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
    violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
};

export function StatCard({
    icon: StatIcon,
    label,
    value,
    accent,
}: {
    icon: Icon;
    label: string;
    value: number;
    accent: string;
}) {
    return (
        <div className="glass p-2.5 sm:p-3 rounded-2xl min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
                {/* Phones: three cards share ~110px each — drop the icon so the label fits. */}
                <div className={`hidden sm:flex size-8 rounded-lg items-center justify-center shrink-0 ${STAT_ACCENTS[accent]}`}>
                    <StatIcon className="size-4" weight="bold" />
                </div>
                <div className="min-w-0">
                    <p className="text-metric leading-none text-ink dark:text-white">{value}</p>
                    {/* Phones: sentence case so "Organizations" fits whole in a third of the
                        screen (uppercase didn't); still wraps rather than cuts if a language runs longer. */}
                    <p className="text-eyebrow max-sm:normal-case max-sm:tracking-normal leading-tight text-ink-soft dark:text-slate-400 mt-1 break-words hyphens-auto">{label}</p>
                </div>
            </div>
        </div>
    );
}

/** Nothing in the list for the current search / filter — say so and offer the way back. */
export function EmptyState({ label, onClear }: { label: string; onClear?: () => void }) {
    const t = useTranslation();
    return (
        <SharedEmptyState
            icon={MagnifyingGlassIcon}
            title={t('state.empty', { label })}
            hint={onClear ? t('empty.noMatchHint') : undefined}
            action={
                onClear && (
                    <Button size="sm" variant="tonal" icon={XIcon} onClick={onClear}>
                        {t('empty.clearFilters')}
                    </Button>
                )
            }
        />
    );
}

export function ErrorState({ message }: { message: string }) {
    const t = useTranslation();
    return (
        <div className="py-16 text-center space-y-1">
            <p className="text-label text-red-500">{t('state.error')}</p>
            <p className="text-small text-gray-400">{message}</p>
        </div>
    );
}
