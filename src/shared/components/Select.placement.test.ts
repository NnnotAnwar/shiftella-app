import { describe, expect, it } from 'vitest';
import { placeList } from './Select';

const trigger = (top: number) => ({ top, bottom: top + 36, left: 16, width: 300 });

describe('placeList', () => {
    it('opens under the trigger with the full height when there is room', () => {
        const c = placeList(trigger(100), 800);
        expect(c.top).toBe(140);
        expect(c.bottom).toBeUndefined();
        expect(c.maxHeight).toBe(256);
    });

    it('caps the height to the space left below so no option is off screen', () => {
        const c = placeList(trigger(500), 800); // 800 - 536 - 12 = 252 below
        expect(c.top).toBe(540);
        expect(c.maxHeight).toBe(252);
    });

    it('flips above a trigger near the bottom of the screen', () => {
        const c = placeList(trigger(700), 800);
        expect(c.top).toBeUndefined();
        expect(c.bottom).toBe(104);
        expect(c.maxHeight).toBe(256);
    });
});
