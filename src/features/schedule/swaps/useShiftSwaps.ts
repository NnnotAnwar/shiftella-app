import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@shared/api/supabaseClient';
import { uniqueChannelName } from '@shared/api/realtimeChannels';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import type { User } from '@shared/types';
import { usePlanErrorHandler } from '@features/billing/useBilling';
import { swapErrorKey, swapService } from './swapService';

export const swapKeys = { all: ['shift-swaps'] as const };

/**
 * --- useShiftSwaps ---
 * Swaps visible to the user + the member actions (offer, take, withdraw).
 * Admin decisions live in the Requests inbox (useRequests). Realtime keeps
 * offers fresh, so a taken offer disappears for everyone at once.
 */
export function useShiftSwaps(user: User | null) {
    const t = useTranslation();
    const qc = useQueryClient();
    const planError = usePlanErrorHandler();

    const list = useQuery({ queryKey: swapKeys.all, queryFn: swapService.list, enabled: !!user });

    useEffect(() => {
        if (!user) return;
        const ch = supabase
            .channel(uniqueChannelName(`shift-swaps:${user.organization_id}`))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'shift_swaps', filter: `organization_id=eq.${user.organization_id}` }, () => {
                qc.invalidateQueries({ queryKey: swapKeys.all });
            })
            .subscribe();
        return () => {
            supabase.removeChannel(ch);
        };
    }, [user, qc]);

    const refresh = () => {
        qc.invalidateQueries({ queryKey: swapKeys.all });
        qc.invalidateQueries({ queryKey: ['schedule'] });
    };
    const blockedMsg = (e: unknown) => {
        const key = swapErrorKey(e);
        return key ? t(key) : t('swap.error');
    };

    const offer = useMutation({
        mutationFn: (shiftId: string) => swapService.offer(shiftId),
        onSuccess: refresh,
        // e.g. offered meanwhile on another device / it already started: reload so
        // the row shows its real state instead of a dead "Offer" button.
        onError: (e) => {
            refresh();
            if (!planError(e)) toast(t('swap.error'), 'error');
        },
    });
    const take = useMutation({
        mutationFn: (id: string) => swapService.take(id),
        onSuccess: () => {
            refresh();
            toast(t('swap.taken'), 'success');
        },
        onError: (e) => {
            refresh();
            if (!planError(e)) toast(blockedMsg(e), 'error');
        },
    });
    const withdraw = useMutation({
        mutationFn: (id: string) => swapService.withdraw(id),
        onSuccess: refresh,
        // Already decided / taken back elsewhere: reload so the stale chip goes away.
        onError: () => {
            refresh();
            toast(t('swap.error'), 'error');
        },
    });

    return { list, swaps: list.data ?? [], offer, take, withdraw, blockedMsg };
}
