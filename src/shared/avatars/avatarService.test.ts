import { describe, expect, it } from 'vitest';
import { squareCrop } from './avatarService';

describe('squareCrop', () => {
    it('takes the centred square of a landscape, portrait and square picture', () => {
        expect(squareCrop(4000, 3000)).toEqual({ side: 3000, sx: 500, sy: 0 });
        expect(squareCrop(1080, 1920)).toEqual({ side: 1080, sx: 0, sy: 420 });
        expect(squareCrop(256, 256)).toEqual({ side: 256, sx: 0, sy: 0 });
    });
});
