import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { venueNetworkService } from './venueNetworkService';
import { venueNetworkErrorKey } from './venueNetworkErrors';

/**
 * --- useVenueNetwork ---
 * One location's venue networks + exceptions, and the actions on them. Each
 * action saves at once (the address must be read while the manager is on the
 * venue Wi-Fi, so it can't wait for the form's Save).
 */
export function useVenueNetwork(locationId: string, organizationId: string) {
    const t = useTranslation();
    const qc = useQueryClient();
    const netKey = ['venue-networks', locationId];
    const exKey = ['venue-network-exemptions', locationId];

    const networks = useQuery({ queryKey: netKey, queryFn: () => venueNetworkService.list(locationId) });
    const exemptions = useQuery({ queryKey: exKey, queryFn: () => venueNetworkService.exemptions(locationId) });
    const members = useQuery({
        queryKey: ['venue-network-members', organizationId],
        queryFn: () => venueNetworkService.members(organizationId),
        enabled: !!organizationId,
    });

    const fail = (err: unknown) => {
        const key = venueNetworkErrorKey(err);
        toast(key ? t(key) : t('venueNet.error'), 'error');
    };
    const refreshAll = () =>
        Promise.all([
            qc.invalidateQueries({ queryKey: netKey }),
            // The switch lives in location_settings (turned off with the last network).
            qc.invalidateQueries({ queryKey: ['location-settings'] }),
        ]);

    const addCurrent = useMutation({
        mutationFn: (label: string | null) => venueNetworkService.addCurrent(locationId, label),
        onSuccess: () => {
            toast(t('venueNet.added'), 'success');
            return refreshAll();
        },
        onError: fail,
    });

    const remove = useMutation({
        mutationFn: (id: string) => venueNetworkService.remove(id),
        onSuccess: refreshAll,
        onError: fail,
    });

    const setCheck = useMutation({
        mutationFn: (enabled: boolean) => venueNetworkService.setCheck(locationId, enabled),
        onSuccess: refreshAll,
        onError: fail,
    });

    const setExemptions = useMutation({
        mutationFn: (userIds: string[]) => venueNetworkService.setExemptions(locationId, userIds),
        onMutate: async (userIds) => {
            await qc.cancelQueries({ queryKey: exKey });
            const prev = qc.getQueryData<string[]>(exKey);
            qc.setQueryData(exKey, userIds);
            return { prev };
        },
        onError: (err, _ids, ctx) => {
            if (ctx?.prev) qc.setQueryData(exKey, ctx.prev);
            fail(err);
        },
        onSettled: () => qc.invalidateQueries({ queryKey: exKey }),
    });

    return { networks, exemptions, members, addCurrent, remove, setCheck, setExemptions };
}
