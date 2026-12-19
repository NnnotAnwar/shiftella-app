import { describe, expect, it, beforeEach, vi } from 'vitest';
import { isDarkColor, onThemeChanged, parseLaunchHash, postEvent, readLaunch } from './telegramWebApp';
import { confirmWindow, tgLanguage } from './tgFormat';

const initData = new URLSearchParams({
    query_id: 'AAH',
    user: JSON.stringify({ id: 42, first_name: 'Eva', language_code: 'sk' }),
    auth_date: '1800000000',
    hash: 'a'.repeat(64),
}).toString();

const hashFor = (extra: Record<string, string> = {}) =>
    '#' + new URLSearchParams({ tgWebAppData: initData, tgWebAppVersion: '8.0', tgWebAppPlatform: 'ios', ...extra }).toString();

describe('parseLaunchHash', () => {
    it('reads the signed launch data, theme and language', () => {
        const l = parseLaunchHash(hashFor({ tgWebAppThemeParams: JSON.stringify({ bg_color: '#17212b' }) }));
        expect(l?.initData).toBe(initData);
        expect(l?.theme.bg_color).toBe('#17212b');
        expect(l?.languageCode).toBe('sk');
    });

    it('ignores hashes that are not a Telegram launch', () => {
        expect(parseLaunchHash('')).toBeNull();
        expect(parseLaunchHash('#/tg?demo=1')).toBeNull();
        expect(parseLaunchHash('#tgWebAppData=' + encodeURIComponent('user=x'))).toBeNull(); // no hash field
    });

    it('survives a broken theme', () => {
        expect(parseLaunchHash(hashFor({ tgWebAppThemeParams: '{nope' }))?.theme).toEqual({});
    });
});

describe('readLaunch', () => {
    beforeEach(() => sessionStorage.clear());

    it('keeps the launch for a reload without the hash', () => {
        expect(readLaunch(hashFor())?.initData).toBe(initData);
        expect(readLaunch('')?.initData).toBe(initData);
    });

    it('is null outside Telegram', () => {
        expect(readLaunch('')).toBeNull();
    });
});

describe('isDarkColor', () => {
    it('tells dark from light backgrounds', () => {
        expect(isDarkColor('#17212b')).toBe(true);
        expect(isDarkColor('#ffffff')).toBe(false);
        expect(isDarkColor('nope')).toBeNull();
        expect(isDarkColor(undefined)).toBeNull();
    });
});

describe('postEvent / theme events', () => {
    it('talks to the mobile webview proxy', () => {
        const proxy = { postEvent: vi.fn() };
        (window as unknown as { TelegramWebviewProxy: unknown }).TelegramWebviewProxy = proxy;
        postEvent('web_app_open_link', { url: 'https://shiftella.app/' });
        expect(proxy.postEvent).toHaveBeenCalledWith('web_app_open_link', '{"url":"https://shiftella.app/"}');
        delete (window as unknown as { TelegramWebviewProxy?: unknown }).TelegramWebviewProxy;
    });

    it('delivers theme_changed and unsubscribes', () => {
        const handler = vi.fn();
        const off = onThemeChanged(handler);
        const w = window as unknown as { Telegram: { WebView: { receiveEvent: (t: string, d: unknown) => void } } };
        w.Telegram.WebView.receiveEvent('theme_changed', { theme_params: { bg_color: '#000000' } });
        w.Telegram.WebView.receiveEvent('viewport_changed', {});
        expect(handler).toHaveBeenCalledTimes(1);
        off();
        w.Telegram.WebView.receiveEvent?.('theme_changed', { theme_params: { bg_color: '#ffffff' } });
        expect(handler).toHaveBeenCalledTimes(1);
    });
});

describe('tgFormat', () => {
    it('maps Telegram languages to UI languages', () => {
        expect(tgLanguage('cs')).toBe('cs');
        expect(tgLanguage('uk')).toBe('uk');
        expect(tgLanguage('sk-SK')).toBe('sk');
        expect(tgLanguage('ru')).toBe('en');
        expect(tgLanguage(null)).toBe('en');
    });

    it('covers every shift start for Confirm all', () => {
        const w = confirmWindow([{ starts_at: '2026-12-22T08:00:00Z' }, { starts_at: '2026-12-20T08:00:00Z' }]);
        expect(w?.from).toBe('2026-12-20T08:00:00.000Z');
        expect(new Date(w!.to).getTime()).toBeGreaterThan(new Date('2026-12-22T08:00:00Z').getTime());
        expect(confirmWindow([])).toBeNull();
    });
});
