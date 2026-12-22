import { useMutation, useQueryClient } from '@tanstack/react-query';
import { shiftService } from '../shiftService';
import { toast } from '@shared/toast/toastStore';
import { type Shift, type ShiftWithProfile, type User, type Location } from '@shared/types';
import { shiftKeys } from '../shiftKeys';
import type { ActiveShiftStatus } from '../shiftService';
import type { TranslationKey } from '@shared/i18n/translations';
import { venueNetworkErrorKey } from '@features/locations/venueNetwork/venueNetworkErrors';
import { AlreadyClockedInError } from '../clockErrors';

type Translate = (key: TranslationKey) => string;

/**
 * --- useShiftMutations ---
 * The three shift actions as React Query mutations with optimistic updates and
 * rollback. This replaces the old hand-rolled isStarting/isEnding/... booleans
 * and per-action try/catch: `isPending` guards double-submits, `onError` rolls
 * the cache back to the pre-action snapshot and surfaces a toast, and
 * `onSettled` reconciles with the server.
 */
export function useShiftMutations(user: User | null, t?: Translate) {
    const qc = useQueryClient();
    // A server refusal with a known code (e.g. clock-in off the venue network)
    // in the user's language; anything else keeps the server's message.
    const errorText = (err: unknown, fallback: string) => {
        const key = venueNetworkErrorKey(err);
        if (key && t) return t(key);
        const msg = (err as { message?: unknown } | null)?.message;
        // The location was archived / isn't yours (database guard, 20261222130000).
        if (t && typeof msg === 'string' && msg.includes('LOCATION_UNAVAILABLE')) return t('shifts.locationUnavailable');
        return err instanceof Error ? err.message : fallback;
    };
    // Clocked in/out off the venue network but let through (an exception, or a
    // clock-out): a gentle heads-up, never blocking.
    const noteOffSite = (onSite: boolean | null | undefined) => {
        if (onSite === false && t) toast(t('venueNet.offSiteToast'), 'info');
    };
    const boardKey = shiftKeys.board(user?.organization_id ?? 'anon');
    const activeKey = shiftKeys.active(user?.id ?? 'anon');
    const historyKey = shiftKeys.history(user?.id ?? 'anon');
    const locationsKey = user ? shiftKeys.locations(user.organization_id) : null;

    const reconcileActiveBoard = () => {
        qc.invalidateQueries({ queryKey: activeKey });
        qc.invalidateQueries({ queryKey: boardKey });
        if (user) qc.invalidateQueries({ queryKey: ['shift-status', user.id] });
    };

    const startShift = useMutation({
        mutationFn: (locationId: string) => {
            if (!user) throw new Error('You must be signed in to start a shift.');
            return shiftService.startShift(user, locationId);
        },
        onMutate: async (locationId) => {
            if (!user) return {};
            await qc.cancelQueries({ queryKey: boardKey });
            await qc.cancelQueries({ queryKey: ['shift-status', user.id] });
            const prevBoard = qc.getQueryData<ShiftWithProfile[]>(boardKey);
            const prevStatus = qc.getQueryData(['shift-status', user.id]);

            const optimistic: ShiftWithProfile = {
                id: `optimistic-${Date.now()}`,
                user_id: user.id,
                location_id: locationId,
                previous_location_id: null,
                organization_id: user.organization_id,
                started_at: new Date().toISOString(),
                ended_at: null,
                role: user.role.name,
                profiles: {
                    username: user.username,
                    first_name: user.first_name,
                    last_name: user.last_name,
                },
            };
            qc.setQueryData<ShiftWithProfile[]>(boardKey, (b = []) => [...b, optimistic]);

            // Optimistic status for profile badges (with location name from cache if available)
            let locName: string | null = null;
            if (locationsKey) {
                const locs = qc.getQueryData<Location[] | undefined>(locationsKey) || [];
                const found = locs.find((l: Location) => l.id === locationId);
                locName = found?.name ?? null;
            }
            const optimisticStatus = {
                started_at: new Date().toISOString(),
                location_id: locationId,
                location_name: locName,
            };
            qc.setQueryData(['shift-status', user.id], optimisticStatus);

            return { prevBoard, prevStatus };
        },
        onError: (err, _vars, ctx) => {
            // A refused clock-in (e.g. off the venue network) must leave no
            // trace: drop the optimistic row even if the board wasn't cached.
            if (ctx?.prevBoard) qc.setQueryData(boardKey, ctx.prevBoard);
            else qc.setQueryData<ShiftWithProfile[]>(boardKey, (b) => b?.filter((s) => !s.id.startsWith('optimistic-')));
            if (ctx && user) {
                qc.setQueryData(['shift-status', user.id], ctx.prevStatus ?? null);
            }
            // Clocked in from another device a moment ago: not a failure — say so;
            // onSettled refetches the running shift so the screen shows it.
            if (err instanceof AlreadyClockedInError) {
                toast(t ? t('shifts.alreadyIn') : "You're already clocked in.", 'info');
                return;
            }
            toast(errorText(err, 'Could not start your shift. Please try again.'));
        },
        onSuccess: (shift) => {
            qc.setQueryData<Shift | null>(activeKey, shift);
            noteOffSite(shift.clock_in_on_site);
            if (user) qc.invalidateQueries({ queryKey: ['shift-status', user.id] });
        },
        onSettled: reconcileActiveBoard,
    });

    const endShift = useMutation({
        mutationFn: (shiftId: string) => shiftService.endShift(shiftId),
        onMutate: async (shiftId) => {
            await qc.cancelQueries({ queryKey: boardKey });
            await qc.cancelQueries({ queryKey: ['shift-status', user?.id ?? 'anon'] });
            const prevBoard = qc.getQueryData<ShiftWithProfile[]>(boardKey);
            const prevActive = qc.getQueryData<Shift | null>(activeKey);
            const prevStatus = user ? qc.getQueryData<ActiveShiftStatus | null>(['shift-status', user.id]) : null;

            qc.setQueryData<ShiftWithProfile[]>(boardKey, (b = []) => b.filter((s) => s.id !== shiftId));
            qc.setQueryData<Shift | null>(activeKey, null);
            if (user) qc.setQueryData(['shift-status', user.id], null);

            return { prevBoard, prevActive, prevStatus };
        },
        onError: (err, _vars, ctx) => {
            // Clocked out already (kiosk / another device): keep it ended, just say so.
            if (err instanceof Error && err.message === 'ALREADY_ENDED') {
                toast(t ? t('shifts.alreadyEnded') : 'You were already clocked out.', 'info');
                return;
            }
            if (ctx?.prevBoard) qc.setQueryData(boardKey, ctx.prevBoard);
            if (ctx?.prevActive !== undefined) qc.setQueryData(activeKey, ctx.prevActive);
            if (ctx?.prevStatus !== undefined && user) {
                qc.setQueryData(['shift-status', user.id], ctx.prevStatus);
            }
            toast(errorText(err, 'Could not end your shift. Please try again.'));
        },
        onSuccess: (shift) => noteOffSite(shift.clock_out_on_site),
        onSettled: () => {
            reconcileActiveBoard();
            qc.invalidateQueries({ queryKey: historyKey });
            if (user) qc.invalidateQueries({ queryKey: ['shift-status', user.id] });
        },
    });

    const changeLocation = useMutation({
        mutationFn: ({ shiftId, newLocationId, previousLocationId }: {
            shiftId: string;
            newLocationId: string;
            previousLocationId: string | null;
        }) => shiftService.changeShiftLocation(shiftId, newLocationId, previousLocationId),
        onMutate: async ({ shiftId, newLocationId, previousLocationId }) => {
            await qc.cancelQueries({ queryKey: activeKey });
            await qc.cancelQueries({ queryKey: ['shift-status', user?.id ?? 'anon'] });
            const prevActive = qc.getQueryData<Shift | null>(activeKey);
            const prevBoard = qc.getQueryData<ShiftWithProfile[]>(boardKey);
            const prevStatus = user ? qc.getQueryData<ActiveShiftStatus | null>(['shift-status', user.id]) : null;

            qc.setQueryData<Shift | null>(activeKey, (s) =>
                s ? { ...s, location_id: newLocationId, previous_location_id: previousLocationId } : s,
            );
            qc.setQueryData<ShiftWithProfile[]>(boardKey, (b = []) =>
                b.map((s) =>
                    s.id === shiftId
                        ? { ...s, location_id: newLocationId, previous_location_id: previousLocationId }
                        : s,
                ),
            );

            if (user && prevStatus) {
                let locName: string | null = prevStatus.location_name;
                if (locationsKey) {
                    const locs = qc.getQueryData<Location[] | undefined>(locationsKey) || [];
                    const found = locs.find((l: Location) => l.id === newLocationId);
                    locName = found?.name ?? locName;
                }
                qc.setQueryData(['shift-status', user.id], {
                    ...prevStatus,
                    location_id: newLocationId,
                    location_name: locName,
                });
            }

            return { prevActive, prevBoard, prevStatus };
        },
        onError: (err, _vars, ctx) => {
            // Clocked out meanwhile (kiosk / another device): nothing to move — say so.
            if (err instanceof Error && err.message === 'ALREADY_ENDED') {
                qc.setQueryData(activeKey, null);
                if (user) qc.setQueryData(['shift-status', user.id], null);
                if (user) qc.invalidateQueries({ queryKey: ['shift-status', user.id] });
                toast(t ? t('shifts.alreadyEnded') : 'You were already clocked out.', 'info');
                return;
            }
            if (ctx?.prevActive !== undefined) qc.setQueryData(activeKey, ctx.prevActive);
            if (ctx?.prevBoard) qc.setQueryData(boardKey, ctx.prevBoard);
            if (ctx?.prevStatus !== undefined && user) {
                qc.setQueryData(['shift-status', user.id], ctx.prevStatus);
            }
            // e.g. VENUE_NETWORK_REQUIRED: moving to a location that needs its Wi-Fi.
            toast(errorText(err, 'Could not change location. Please try again.'));
        },
        onSettled: reconcileActiveBoard,
    });

    return { startShift, endShift, changeLocation };
}
