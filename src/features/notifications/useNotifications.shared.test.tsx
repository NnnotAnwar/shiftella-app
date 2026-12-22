import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { ShiftAuditLog } from '@shared/types';

// Two bells (desktop rail + mobile header) of one user share their state and channel.

const rt = vi.hoisted(() => ({
    channels: [] as { state: string; cb?: (status: string, err?: unknown) => void }[],
}));

vi.mock('@features/auth/AuthContext', () => ({
    useAuthContext: () => ({ user: { id: 'u-shared' } }),
}));
vi.mock('./notificationsService', () => ({
    notificationsService: { getMyNotifications: vi.fn() },
}));
vi.mock('@shared/api/supabaseClient', () => ({
    supabase: {
        channel: vi.fn(() => {
            const ch = {
                state: 'joined',
                cb: undefined as ((status: string, err?: unknown) => void) | undefined,
                on: vi.fn(() => ch),
                subscribe: vi.fn((cb: (status: string, err?: unknown) => void) => {
                    ch.cb = cb;
                    return ch;
                }),
            };
            rt.channels.push(ch);
            return ch;
        }),
        removeChannel: vi.fn(),
    },
}));

import { useNotifications } from './useNotifications';
import { notificationsService } from './notificationsService';
import { supabase } from '@shared/api/supabaseClient';

const row = (id: string): ShiftAuditLog =>
    ({ id, action: 'create', organization_id: 'o', created_at: '2026-01-01T10:00:00Z', details: {} }) as unknown as ShiftAuditLog;

function twoBells() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const a = renderHook(() => useNotifications(), { wrapper });
    const b = renderHook(() => useNotifications(), { wrapper });
    return { a, b };
}

// Node's own (empty) localStorage shadows jsdom's — give the module a real one.
const store = new Map<string, string>();
const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
};

beforeEach(() => {
    vi.clearAllMocks();
    rt.channels.length = 0;
    store.clear();
    vi.stubGlobal('localStorage', ls);
    Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    vi.mocked(notificationsService.getMyNotifications).mockResolvedValue([row('n1'), row('n2')]);
});

afterEach(() => vi.unstubAllGlobals());

describe('useNotifications — two bells', () => {
    it('share seen + dismissed state', async () => {
        const { a, b } = twoBells();
        await waitFor(() => expect(b.result.current.notifications).toHaveLength(2));
        expect(b.result.current.unread).toBe(2);

        act(() => a.result.current.dismiss('n1'));
        expect(b.result.current.notifications.map((n) => n.id)).toEqual(['n2']);

        act(() => a.result.current.markSeen());
        expect(b.result.current.unread).toBe(0);
        // Seen = the newest notification's server time, not the device clock.
        expect(store.get('notifications_seen_at:u-shared')).toBe('2026-01-01T10:00:00.000Z');

        a.unmount();
        b.unmount();
    });

    it('keep one channel, and a realtime retry keeps both bells counted', async () => {
        vi.useFakeTimers();
        try {
            const { a, b } = twoBells();
            expect(rt.channels).toHaveLength(1);

            // The channel fails → after the backoff a fresh one replaces it.
            act(() => rt.channels[0].cb?.('CHANNEL_ERROR', new Error('x')));
            act(() => vi.advanceTimersByTime(5000));
            expect(rt.channels).toHaveLength(2);
            expect(supabase.removeChannel).toHaveBeenCalledTimes(1);

            // One bell leaves: the other still needs the channel.
            a.unmount();
            expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
            b.unmount();
            expect(supabase.removeChannel).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
        }
    });
});
