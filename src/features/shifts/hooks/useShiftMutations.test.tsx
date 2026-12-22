import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Shift, ShiftWithProfile, User } from '@shared/types';
import { shiftKeys } from '../shiftKeys';

// --- Mocks ---------------------------------------------------------------
vi.mock('../shiftService', () => ({
    shiftService: {
        startShift: vi.fn(),
        endShift: vi.fn(),
        changeShiftLocation: vi.fn(),
    },
}));
vi.mock('@shared/toast/toastStore', () => ({ toast: vi.fn() }));

import { shiftService } from '../shiftService';
import { toast } from '@shared/toast/toastStore';
import { useShiftMutations } from './useShiftMutations';
import { AlreadyClockedInError } from '../clockErrors';

const user: User = {
    id: 'u1',
    username: 'alice',
    first_name: 'Alice',
    last_name: 'A',
    email: 'a@x.io',
    role: { name: 'Employee', is_admin: false, rank: 0 },
    organization_id: 'org1',
};

const boardKey = shiftKeys.board(user.organization_id);
const activeKey = shiftKeys.active(user.id);

const ownShift: ShiftWithProfile = {
    id: 's-own', user_id: 'u1', location_id: 'loc1', previous_location_id: null,
    organization_id: 'org1', started_at: '2026-01-01T08:00:00Z', ended_at: null,
    role: 'Employee', profiles: { username: 'alice', first_name: 'Alice', last_name: 'A' },
};
const otherShift: ShiftWithProfile = {
    id: 's-other', user_id: 'u2', location_id: 'loc1', previous_location_id: null,
    organization_id: 'org1', started_at: '2026-01-01T09:00:00Z', ended_at: null,
    role: 'Employee', profiles: { username: 'bob', first_name: 'Bob', last_name: 'B' },
};

function setup(seed: (qc: QueryClient) => void, t?: (key: string) => string) {
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } });
    seed(qc);
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useShiftMutations(user, t), { wrapper });
    return { qc, result };
}

beforeEach(() => vi.clearAllMocks());

describe('useShiftMutations', () => {
    it('startShift optimistically adds the worker to the board', async () => {
        const { qc, result } = setup((c) => c.setQueryData(boardKey, [otherShift]));
        vi.mocked(shiftService.startShift).mockReturnValue(new Promise(() => {})); // never resolves

        act(() => result.current.startShift.mutate('loc1'));

        await waitFor(() => {
            const board = qc.getQueryData<ShiftWithProfile[]>(boardKey)!;
            expect(board).toHaveLength(2);
            expect(board.some((s) => s.user_id === 'u1' && s.location_id === 'loc1')).toBe(true);
        });
    });

    it('startShift rolls the board back and toasts on error', async () => {
        const { qc, result } = setup((c) => c.setQueryData(boardKey, [otherShift]));
        vi.mocked(shiftService.startShift).mockRejectedValue(new Error('RLS denied'));

        await act(async () => {
            await result.current.startShift.mutateAsync('loc1').catch(() => {});
        });

        expect(qc.getQueryData<ShiftWithProfile[]>(boardKey)).toEqual([otherShift]);
        expect(toast).toHaveBeenCalledWith('RLS denied');
    });

    it('endShift optimistically removes the shift and clears the active cache', async () => {
        const { qc, result } = setup((c) => {
            c.setQueryData(boardKey, [ownShift, otherShift]);
            c.setQueryData(activeKey, ownShift as Shift);
        });
        vi.mocked(shiftService.endShift).mockReturnValue(new Promise(() => {}));

        act(() => result.current.endShift.mutate('s-own'));

        await waitFor(() => {
            expect(qc.getQueryData<ShiftWithProfile[]>(boardKey)).toEqual([otherShift]);
            expect(qc.getQueryData(activeKey)).toBeNull();
        });
    });

    it('changeLocation rolls active + board back on error', async () => {
        const { qc, result } = setup((c) => {
            c.setQueryData(boardKey, [ownShift]);
            c.setQueryData(activeKey, ownShift as Shift);
        });
        vi.mocked(shiftService.changeShiftLocation).mockRejectedValue(new Error('nope'));

        await act(async () => {
            await result.current.changeLocation
                .mutateAsync({ shiftId: 's-own', newLocationId: 'loc2', previousLocationId: 'loc1' })
                .catch(() => {});
        });

        expect(qc.getQueryData<Shift>(activeKey)).toEqual(ownShift);
        expect((qc.getQueryData<ShiftWithProfile[]>(boardKey))![0].location_id).toBe('loc1');
        expect(toast).toHaveBeenCalledWith('nope');
    });

    // Venue network: the server refuses an off-network clock-in with a code.
    const t = (key: string) => `t:${key}`;

    it('a refused clock-in (off the venue network) leaves no optimistic trace and shows the translated reason', async () => {
        const { qc, result } = setup(() => {}, t); // board not cached yet
        vi.mocked(shiftService.startShift).mockRejectedValue({ message: 'VENUE_NETWORK_REQUIRED: Clock-in at this location is only possible on its network.' });

        await act(async () => {
            await result.current.startShift.mutateAsync('loc1').catch(() => {});
        });

        expect(qc.getQueryData<ShiftWithProfile[]>(boardKey) ?? []).toEqual([]);
        expect(qc.getQueryData(['shift-status', 'u1'])).toBeNull();
        expect(toast).toHaveBeenCalledWith('t:venueNet.err.required');
    });

    it('an exception clocking in off-network gets a gentle note', async () => {
        const { result } = setup((c) => c.setQueryData(boardKey, []), t);
        vi.mocked(shiftService.startShift).mockResolvedValue({ ...ownShift, clock_in_on_site: false } as Shift);

        await act(async () => {
            await result.current.startShift.mutateAsync('loc1');
        });

        expect(toast).toHaveBeenCalledWith('t:venueNet.offSiteToast', 'info');
    });

    it('a clock-out off the venue network goes through with a note; on site stays quiet', async () => {
        const { result } = setup((c) => c.setQueryData(boardKey, [ownShift]), t);
        vi.mocked(shiftService.endShift).mockResolvedValueOnce({ ...ownShift, ended_at: '2026-01-01T16:00:00Z', clock_out_on_site: false } as Shift);
        await act(async () => {
            await result.current.endShift.mutateAsync('s-own');
        });
        expect(toast).toHaveBeenCalledWith('t:venueNet.offSiteToast', 'info');

        vi.mocked(toast).mockClear();
        vi.mocked(shiftService.endShift).mockResolvedValueOnce({ ...ownShift, ended_at: '2026-01-01T16:00:00Z', clock_out_on_site: true } as Shift);
        await act(async () => {
            await result.current.endShift.mutateAsync('s-own');
        });
        expect(toast).not.toHaveBeenCalled();
    });

    it('clocked in from another device a moment ago: a friendly note and the running shift is refetched', async () => {
        const { qc, result } = setup((c) => {
            c.setQueryData(boardKey, []);
            c.setQueryData(activeKey, null);
        }, t);
        const invalidate = vi.spyOn(qc, 'invalidateQueries');
        vi.mocked(shiftService.startShift).mockRejectedValue(new AlreadyClockedInError());

        await act(async () => {
            await result.current.startShift.mutateAsync('loc1').catch(() => {});
        });

        expect(qc.getQueryData<ShiftWithProfile[]>(boardKey)).toEqual([]);
        expect(toast).toHaveBeenCalledWith('t:shifts.alreadyIn', 'info');
        expect(toast).toHaveBeenCalledTimes(1);
        expect(invalidate).toHaveBeenCalledWith({ queryKey: activeKey });
    });

    it('a refused location change (venue network) shows the translated reason', async () => {
        const { result } = setup((c) => c.setQueryData(activeKey, ownShift), t);
        vi.mocked(shiftService.changeShiftLocation).mockRejectedValue({ message: 'VENUE_NETWORK_REQUIRED: Clock-in at this location is only possible on its network.' });

        await act(async () => {
            await result.current.changeLocation
                .mutateAsync({ shiftId: 's-own', newLocationId: 'loc2', previousLocationId: 'loc1' })
                .catch(() => {});
        });

        expect(toast).toHaveBeenCalledWith('t:venueNet.err.required');
    });
});
