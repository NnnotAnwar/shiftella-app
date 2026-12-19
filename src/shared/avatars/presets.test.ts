import { describe, expect, it } from 'vitest';
import { AVATAR_PRESETS, defaultPreset, isPhotoPath, presetFromPath } from './presets';

describe('avatar presets', () => {
    it('keys are unique and fit the DB check', () => {
        const keys = AVATAR_PRESETS.map((p) => p.key);
        expect(new Set(keys).size).toBe(keys.length);
        for (const k of keys) expect(`preset:${k}`).toMatch(/^preset:[a-z0-9-]{1,32}$/);
    });

    it('reads a stored choice', () => {
        expect(presetFromPath('preset:f03')?.key).toBe('f03');
        expect(presetFromPath('preset:nope')).toBeNull();
        expect(presetFromPath('org/user/a.webp')).toBeNull();
        expect(presetFromPath(null)).toBeNull();
    });

    it('tells photos from presets', () => {
        expect(isPhotoPath('org/user/a.webp')).toBe(true);
        expect(isPhotoPath('preset:f03')).toBe(false);
        expect(isPhotoPath(null)).toBe(false);
    });

    it('derives a stable default per person, spread across presets', () => {
        const id = '8b0f6c1e-0000-4000-8000-000000000001';
        expect(defaultPreset(id)).toBe(defaultPreset(id));
        const seen = new Set(Array.from({ length: 60 }, (_, i) => defaultPreset(`user-${i}`).key));
        expect(seen.size).toBeGreaterThan(12);
        expect(AVATAR_PRESETS).toHaveLength(23);
    });
});
