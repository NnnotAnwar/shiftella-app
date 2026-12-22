import { describe, expect, it } from 'vitest';
import { liveLocationId } from './liveLocation';

const locations = [
    { id: 'open', archived_at: null },
    { id: 'gone', archived_at: '2026-12-20T09:00:00Z' },
];

describe('liveLocationId', () => {
    it('keeps a live location', () => {
        expect(liveLocationId('open', locations)).toBe('open');
    });

    it('drops an archived, unknown (another org) or missing id', () => {
        expect(liveLocationId('gone', locations)).toBeNull();
        expect(liveLocationId('elsewhere', locations)).toBeNull();
        expect(liveLocationId(null, locations)).toBeNull();
        expect(liveLocationId(undefined, locations)).toBeNull();
    });
});
