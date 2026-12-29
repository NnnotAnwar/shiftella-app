export type DeviceOs = 'android' | 'ios' | 'other';

/**
 * The visitor's device, from the browser: which app link to offer. An iPad says
 * it is a Mac, so it is told apart by its touch screen. Free of app imports: the
 * static Czech pages (src/seo/page.ts) use it too.
 */
export function deviceOs(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> = navigator): DeviceOs {
    if (/Android/i.test(nav.userAgent)) return 'android';
    if (/iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)) return 'ios';
    return 'other';
}
