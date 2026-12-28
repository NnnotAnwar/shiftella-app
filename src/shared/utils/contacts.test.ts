import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone, normalizeTelegram, telegramUrl } from './contacts';

describe('normalizePhone', () => {
    it.each([
        ['601 234 567', '+420601234567'],
        ['+420 601 234 567', '+420601234567'],
        ['00420 601-234-567', '+420601234567'],
        ['+421 (0) 901 234 567', '+421901234567'],
        ['+380 67 123 45 67', '+380671234567'],
        ['+44 20 7946 0958', '+442079460958'],
    ])('%s → %s', (input, out) => expect(normalizePhone(input)).toBe(out));

    // 0901… is Slovak or Ukrainian: ask for the country code instead of guessing.
    it.each(['', '0901 234 567', '12345', '+0 601 234 567', 'call me', '+420 601 234 567 ext 5', '+1234567890123456'])(
        'refuses "%s"',
        (input) => expect(normalizePhone(input)).toBeNull(),
    );
});

it('formats Czech, Slovak and Ukrainian numbers, leaves others alone', () => {
    expect(formatPhone('+420601234567')).toBe('+420 601 234 567');
    expect(formatPhone('+421901234567')).toBe('+421 901 234 567');
    expect(formatPhone('+380671234567')).toBe('+380 67 123 45 67');
    expect(formatPhone('+442079460958')).toBe('+442079460958');
});

describe('normalizeTelegram', () => {
    it.each([
        ['@eva_d', 'eva_d'],
        ['Eva_D', 'Eva_D'],
        ['https://t.me/eva_d', 'eva_d'],
        ['t.me/eva_d?start=1', 'eva_d'],
        ['telegram.me/eva_d/', 'eva_d'],
    ])('%s → %s', (input, out) => expect(normalizeTelegram(input)).toBe(out));

    it.each(['', '@', 'eva', '1eva_d', 'eva d', 'eva.dvorakova', '+420601234567'])('refuses "%s"', (input) =>
        expect(normalizeTelegram(input)).toBeNull(),
    );

    it('links to the chat', () => expect(telegramUrl('eva_d')).toBe('https://t.me/eva_d'));
});
