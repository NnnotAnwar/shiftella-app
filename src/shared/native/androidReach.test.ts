import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../../../capacitor.config';

/**
 * The Android app should install on as many devices as possible (Play's device
 * catalog). Three things quietly shrink that list — guard them here:
 *   • a plugin with a higher minSdk than Capacitor's own floor (24, Android 7);
 *   • any CAMERA permission or required hardware feature (Play then hides the
 *     app from devices without one — tablets, TVs, Chromebooks);
 *   • a new Capacitor plugin missing from android.includePlugins (it would just
 *     not exist in the Android app).
 * @capacitor/barcode-scanner is iOS-only on purpose: on Android the kiosk QR is
 * scanned by PairQrScannerPlugin (Google code scanner in Play services).
 */
const ANDROID_EXCLUDED = ['@capacitor/barcode-scanner'];
const NOT_PLUGINS = ['@capacitor/android', '@capacitor/ios', '@capacitor/core', '@capacitor/cli', '@capacitor/assets'];

describe('Android device reach', () => {
    it('lists every Capacitor plugin for Android except the iOS-only scanner', () => {
        const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
        const plugins = Object.keys(pkg.dependencies)
            .filter((d) => /capacitor/.test(d) && !NOT_PLUGINS.includes(d) && !ANDROID_EXCLUDED.includes(d))
            .sort();
        expect([...(config.android?.includePlugins ?? [])].sort()).toEqual(plugins);
    });

    it('keeps minSdk at Capacitor’s floor (Android 7)', () => {
        expect(readFileSync('android/variables.gradle', 'utf8')).toMatch(/minSdkVersion = 24\b/);
    });

    it('asks for no camera and requires no hardware', () => {
        const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
        expect(manifest).toMatch(/android\.permission\.CAMERA" tools:node="remove"/);
        expect(manifest).not.toMatch(/<uses-feature[^>]*android:required="true"/);
        expect(manifest).toMatch(/android\.hardware\.screen\.portrait" android:required="false"/);
        expect(manifest).toMatch(/android\.hardware\.touchscreen" android:required="false"/);
    });
});
