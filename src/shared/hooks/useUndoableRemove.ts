import { useCallback, useState } from 'react';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/**
 * One tap + Undo for removing a row (the app's rule for frequent actions — no
 * confirm popups). `remove(id)` hides the row at once and shows a toast with
 * Undo; the real delete (`commit`) runs only when the toast expires. `commit`
 * gets a `restore` callback: call it if the delete fails so the row comes back
 * (the mutation's own onError shows the error).
 *
 *   const undo = useUndoableRemove((id, restore) => del.mutate(id, { onError: restore }));
 *   rows.filter((r) => !undo.hidden.has(r.id))
 *   <button onClick={() => undo.remove(r.id)} />
 */
export function useUndoableRemove(commit: (id: string, restore: () => void) => void, defaultMessage?: string) {
    const t = useTranslation();
    const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());

    const restore = useCallback((id: string) => {
        setHidden((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    }, []);

    const remove = (id: string, message?: string) => {
        setHidden((prev) => new Set(prev).add(id));
        toast(message ?? defaultMessage ?? t('common.removedToast'), 'success', {
            action: { label: t('common.undo'), onClick: () => restore(id) },
            onExpire: () => commit(id, () => restore(id)),
        });
    };

    return { hidden, remove, restore };
}
