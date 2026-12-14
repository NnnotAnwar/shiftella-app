import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ value: false }));
const open = vi.hoisted(() => vi.fn());
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock('@capacitor/browser', () => ({ Browser: { open } }));

async function load() {
    vi.resetModules();
    return import('./demoBuild');
}

describe('openDemoInApp', () => {
    beforeEach(() => open.mockReset());

    it('on the web leaves the click to the link', async () => {
        native.value = false;
        const { openDemoInApp } = await load();
        const preventDefault = vi.fn();
        openDemoInApp({ preventDefault });
        expect(preventDefault).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('in the native app opens the hosted demo in the in-app browser', async () => {
        native.value = true;
        const { openDemoInApp, DEMO_URL } = await load();
        const preventDefault = vi.fn();
        openDemoInApp({ preventDefault });
        expect(preventDefault).toHaveBeenCalled();
        expect(DEMO_URL).toMatch(/^https:\/\/.+\/demo\/index\.html$/);
        expect(open).toHaveBeenCalledWith({ url: DEMO_URL });
    });
});
