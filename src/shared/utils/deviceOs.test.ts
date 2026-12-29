import { describe, expect, it } from 'vitest';
import { deviceOs } from './deviceOs';

const nav = (userAgent: string, platform = '', maxTouchPoints = 0) => ({ userAgent, platform, maxTouchPoints });

describe('deviceOs', () => {
    it.each([
        ['Android phone', nav('Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36', 'Linux armv81', 5), 'android'],
        ['Firefox on Android', nav('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0', 'Linux aarch64', 5), 'android'],
        ['iPhone', nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.3 Mobile Safari/604.1', 'iPhone', 5), 'ios'],
        ['iPad posing as a Mac', nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.3 Safari/605.1.15', 'MacIntel', 5), 'ios'],
        ['Mac', nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.3 Safari/605.1.15', 'MacIntel', 0), 'other'],
        ['Windows laptop with a touch screen', nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36', 'Win32', 10), 'other'],
    ])('%s', (_, n, os) => expect(deviceOs(n)).toBe(os));
});
