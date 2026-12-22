import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useNotificationPrefs } from './notificationPrefs';

const upsert = vi.fn();
const toastMock = vi.fn();
let row: Record<string, boolean> | null = null;
let loadError: { message: string } | null = null;

vi.mock('@features/auth/AuthContext', () => ({ useAuthContext: () => ({ user: AUTH_USER }) }));
vi.mock('@shared/preferences/PreferencesContext', () => ({ useTranslation: () => (k: string) => k }));
vi.mock('@shared/toast/toastStore', () => ({ toast: (...a: unknown[]) => toastMock(...a) }));
vi.mock('@shared/api/supabaseClient', () => ({
    supabase: {
        from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(loadError ? { data: null, error: loadError } : { data: row, error: null }) }) }),
            upsert: (...a: unknown[]) => upsert(...a),
        }),
    },
}));

const AUTH_USER = { id: 'u1' };

describe('useNotificationPrefs', () => {
    beforeEach(() => {
        upsert.mockReset();
        toastMock.mockReset();
        row = { push_enabled: true, shifts: false, account: true, requests: true };
        loadError = null;
    });

    it('is not loaded until the row arrives', async () => {
        const { result } = renderHook(() => useNotificationPrefs());
        expect(result.current.loaded).toBe(false);
        await waitFor(() => expect(result.current.loaded).toBe(true));
        expect(result.current.prefs.shifts).toBe(false);
    });

    it('writes only the switched key', async () => {
        upsert.mockResolvedValue({ error: null });
        const { result } = renderHook(() => useNotificationPrefs());
        await waitFor(() => expect(result.current.loaded).toBe(true));
        act(() => result.current.update({ account: false }));
        expect(result.current.prefs.account).toBe(false);
        const [payload] = upsert.mock.calls[0] as [Record<string, unknown>];
        expect(Object.keys(payload).sort()).toEqual(['account', 'updated_at', 'user_id']);
        expect(toastMock).not.toHaveBeenCalled();
    });

    it('rolls back and toasts when saving fails', async () => {
        upsert.mockResolvedValue({ error: { message: 'nope' } });
        const { result } = renderHook(() => useNotificationPrefs());
        await waitFor(() => expect(result.current.loaded).toBe(true));
        act(() => result.current.update({ push_enabled: false }));
        await waitFor(() => expect(result.current.prefs.push_enabled).toBe(true));
        expect(toastMock).toHaveBeenCalledWith('settings.notif.saveFailed', 'error');
    });

    it('a failed load keeps the switches locked (no fake "all on") until a retry works', async () => {
        loadError = { message: 'network down' };
        const { result } = renderHook(() => useNotificationPrefs());
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.loaded).toBe(false);
        loadError = null;
        act(() => result.current.retry());
        await waitFor(() => expect(result.current.loaded).toBe(true));
        expect(result.current.failed).toBe(false);
        expect(result.current.prefs.shifts).toBe(false);
    });
});
