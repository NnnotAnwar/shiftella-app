import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { KioskMember } from './kioskService';
import { useKioskAvatars } from './useKioskAvatars';

vi.mock('./kioskService', () => ({
    kioskService: {
        avatarLinks: (_token: string, paths: string[]) => Promise.resolve(Object.fromEntries(paths.map((p) => [p, `https://x/${p}`]))),
    },
}));

let n = 0;
const created: string[] = [];
const revoked: string[] = [];

const member = (id: string, avatar: string) => ({ id, avatar }) as unknown as KioskMember;

describe('useKioskAvatars', () => {
    beforeEach(() => {
        n = 0;
        created.length = 0;
        revoked.length = 0;
        vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, blob: () => Promise.resolve(new Blob(['x'])) })));
        URL.createObjectURL = vi.fn(() => {
            const u = `blob:${++n}`;
            created.push(u);
            return u;
        });
        URL.revokeObjectURL = vi.fn((u: string) => void revoked.push(u));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('frees replaced photos and the rest on unmount', async () => {
        const { result, rerender, unmount } = renderHook(({ members }) => useKioskAvatars('tok', members), {
            initialProps: { members: [member('a', 'org/a1.webp')] },
        });
        await waitFor(() => expect(result.current.photos.get('a')).toBe('blob:1'));

        rerender({ members: [member('a', 'org/a2.webp')] });
        await waitFor(() => expect(result.current.photos.get('a')).toBe('blob:2'));
        expect(revoked).toEqual(['blob:1']);

        unmount();
        expect(revoked).toEqual(['blob:1', 'blob:2']);
    });
});
