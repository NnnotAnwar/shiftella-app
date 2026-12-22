import { ArrowClockwiseIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/**
 * Edit / delete icon buttons shared by every admin/timesheet list row.
 *
 * These live in a `table-fixed` actions column that can be as narrow as w-16
 * (64px) on phones, so the tap area is tall (44px, comfortable) but kept
 * horizontally compact (icon + tight padding) — two buttons fit the column
 * instead of spilling over the neighbouring cells. Labels are localized for
 * screen readers.
 */
const BTN =
    'flex items-center justify-center shrink-0 min-h-11 px-1.5 sm:px-2.5 rounded-lg text-gray-400 transition-colors';

export function ActionButtons({
    onEdit,
    onDelete,
    onResend,
    name,
}: {
    onEdit: () => void;
    onDelete?: () => void;
    /** Invited, not accepted yet: send the invitation again. */
    onResend?: () => void;
    /** What the row is ("Jana Nováková"): screen readers hear "Edit: Jana Nováková", not a list of identical "Edit"s. */
    name?: string;
}) {
    const t = useTranslation();
    const label = (action: string) => (name ? `${action}: ${name}` : action);
    return (
        <div className="flex items-center justify-end gap-0.5 sm:gap-1" onClick={(e) => e.stopPropagation()}>
            {onResend && (
                <button
                    onClick={onResend}
                    className={`${BTN} hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10`}
                    aria-label={label(t('admin.inviteResend'))}
                    title={t('admin.inviteResend')}
                >
                    <ArrowClockwiseIcon className="w-4 h-4" weight="bold" />
                </button>
            )}
            <button
                onClick={onEdit}
                className={`${BTN} hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10`}
                aria-label={label(t('common.edit'))}
            >
                <PencilSimpleIcon className="w-4 h-4" weight="bold" />
            </button>
            {onDelete && (
                <button
                    onClick={onDelete}
                    className={`${BTN} hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}
                    aria-label={label(t('common.delete'))}
                >
                    <TrashIcon className="w-4 h-4" weight="bold" />
                </button>
            )}
        </div>
    );
}
