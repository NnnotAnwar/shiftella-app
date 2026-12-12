import { describe, it, expect } from 'vitest';
import { isNewOpen } from './usageLogic';

describe('app open count', () => {
    it('treats an open as new only after the gap', () => {
        expect(isNewOpen(null, 1000, 500)).toBe(true);
        expect(isNewOpen(1000, 1400, 500)).toBe(false);
        expect(isNewOpen(1000, 1500, 500)).toBe(true);
    });
});
