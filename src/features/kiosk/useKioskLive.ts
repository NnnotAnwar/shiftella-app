import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { kioskClient } from '@shared/api/supabaseClient';
import { joinTopic } from '@shared/api/realtimeChannels';

/** Wait this long after the last ping before refetching: a bulk rota change sends many. */
export const KIOSK_LIVE_DEBOUNCE_MS = 800;

/**
 * --- KIOSK LIVE UPDATES ---
 * Listens on the public broadcast topics kiosk:<location_id> (see
 * supabase/migrations/20261216120000_kiosk_realtime_ping.sql): a clock in/out,
 * rota change or PIN change there sends an empty "changed" ping, and the tablet
 * refetches its ['kiosk', …] queries, so the name grid and the board update
 * within a second. The ping carries no data; the refetch still goes through the
 * device token. Polling in KioskPage stays as the fallback (offline, socket lost).
 * The topic name is fixed by the server, so a re-join waits for the old channel
 * to leave (joinTopic) instead of picking up the leaving one.
 */
export function useKioskLive(locationIds: readonly string[]) {
    const queryClient = useQueryClient();
    // A stable key, so a refetch that returns the same locations keeps the channels.
    const key = [...new Set(locationIds)].sort().join(',');

    useEffect(() => {
        if (!key) return;
        const client = kioskClient();
        let timer: number | undefined;
        const ping = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['kiosk'] }), KIOSK_LIVE_DEBOUNCE_MS);
        };
        const leave = key.split(',').map((id) => joinTopic(client, `kiosk:${id}`, (ch) => ch.on('broadcast', { event: 'changed' }, ping).subscribe()));
        return () => {
            window.clearTimeout(timer);
            leave.forEach((fn) => fn());
        };
    }, [key, queryClient]);
}
