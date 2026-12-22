import { useCallback, useRef, useState } from 'react';
import { toast, toastStore } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/**
 * One tap + Undo for removing a row (the app's rule for frequent actions — no
 * confirm popups). `remove(id)` hides the row at once and shows a toast with
 * Undo; the real delete (`commit`) runs only when the toast expires. `commit`
 * returns the request's promise (use `mutateAsync`): if it rejects, the row
 * comes back (the mutation's own onError shows the error). Using the promise,
 * not per-call `mutate` callbacks, keeps that working when two removals
 * overlap on the same mutation.
 *
 * `restore(id)` brings a row back and cancels its pending delete. `flush()`
 * commits every pending removal now — call it before an action that must see
 * them done (e.g. adding a row back that is only hidden, or a count limit).
 *
 *   const undo = useUndoableRemove((id) => del.mutateAsync(id));
 *   rows.filter((r) => !undo.hidden.has(r.id))
 *   <button onClick={() => undo.remove(r.id)} />
 */
export function useUndoableRemove(commit: (id: string) => Promise<unknown>, defaultMessage?: string) {
    const t = useTranslation();
    const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
    /** Removals waiting for their toast to expire: row id → toast id. */
    const pending = useRef(new Map<string, number>());
    /** Deletes already sent and not answered yet (flush waits for them too). */
    const inflight = useRef(new Map<string, Promise<unknown>>());

    const restore = useCallback((id: string) => {
        pending.current.delete(id);
        setHidden((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    }, []);

    const run = (id: string) => {
        pending.current.delete(id);
        const p = commit(id)
            .catch(() => restore(id))
            .finally(() => inflight.current.delete(id));
        inflight.current.set(id, p);
        return p;
    };

    const remove = (id: string, message?: string) => {
        if (pending.current.has(id)) return; // a double tap: already on its way out
        setHidden((prev) => new Set(prev).add(id));
        const toastId = toast(message ?? defaultMessage ?? t('common.removedToast'), 'success', {
            action: { label: t('common.undo'), onClick: () => restore(id) },
            // Restored meanwhile (Undo, or restore() from code): nothing to delete.
            onExpire: () => {
                if (pending.current.has(id)) void run(id);
            },
        });
        pending.current.set(id, toastId);
    };

    const flush = () => {
        const started = [...pending.current.entries()].map(([id, toastId]) => {
            toastStore.dismiss(toastId, true); // closes the toast without its onExpire
            return run(id);
        });
        // Also wait for deletes whose toast already ended but haven't answered yet.
        return Promise.all([...started, ...inflight.current.values()]);
    };

    return { hidden, remove, restore, flush };
}
