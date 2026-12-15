import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { rotaReadKeys, rotaReadService } from './rotaReadService';

/**
 * Read status of one month. `onlyMe` = the caller's own row (the member banner);
 * otherwise rota readers get the whole team. `version` re-keys the query when
 * the rota on screen changes, so the chip follows edits and publishing.
 */
export function useRotaReadStatus(monthKey: string, opts: { enabled: boolean; onlyMe?: boolean; version?: string }) {
    const onlyMe = !!opts.onlyMe;
    return useQuery({
        queryKey: [...rotaReadKeys.month(monthKey, onlyMe), opts.version ?? ''],
        queryFn: () => rotaReadService.status(monthKey, onlyMe),
        enabled: opts.enabled,
        staleTime: 30_000,
    });
}

/** One tap: "I have read it" → toast, refresh every read-status view. */
export function useAcknowledgeRota() {
    const t = useTranslation();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (monthKey: string) => rotaReadService.acknowledge(monthKey),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: rotaReadKeys.all });
            toast(t('rotaAck.done'), 'success');
        },
        onError: () => toast(t('rotaAck.error'), 'error'),
    });
}

export function useRemindRota() {
    const t = useTranslation();
    return useMutation({
        mutationFn: (monthKey: string) => rotaReadService.remind(monthKey),
        onSuccess: (n) => toast(n > 0 ? t('rotaRead.reminded', { n }) : t('rotaRead.remindedNone'), n > 0 ? 'success' : 'info'),
        onError: (err) => toast(err instanceof Error ? err.message : t('common.actionFailed'), 'error'),
    });
}
