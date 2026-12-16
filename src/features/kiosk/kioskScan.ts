import { Capacitor, registerPlugin } from '@capacitor/core';
import { pairCodeFromScan } from './kioskLogic';

/**
 * --- PAIRING QR SCAN (native app only) ---
 * Android: the app's own PairQrScanner plugin
 * (android/app/src/main/java/com/shiftella/app/PairQrScannerPlugin.java) —
 * the Google code scanner from Play services. No camera permission, no camera
 * libraries in the app, works on every supported Android version.
 * @capacitor/barcode-scanner is left out of the Android build
 * (capacitor.config.ts → android.includePlugins).
 * iOS: @capacitor/barcode-scanner (its own full-screen camera view, asks for the
 * camera permission itself).
 * The web build hides the button: a browser tablet opens the QR link with its own
 * camera app instead, and no plugin's web fallback is ever loaded.
 */
interface PairQrScannerPlugin {
    scan(): Promise<{ value: string }>;
}
const PairQrScanner = registerPlugin<PairQrScannerPlugin>('PairQrScanner');

const isAndroid = (): boolean => Capacitor.getPlatform() === 'android';

export const canScanPairQr = (): boolean =>
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable(isAndroid() ? 'PairQrScanner' : 'CapacitorBarcodeScanner');

export type PairScan =
    | { kind: 'code'; code: string }
    /** Closed the camera: nothing to say. */
    | { kind: 'cancelled' }
    /** No camera permission. */
    | { kind: 'denied' }
    /** A QR, but not a pairing one. */
    | { kind: 'notPairing' }
    | { kind: 'error' };

/** @capacitor/barcode-scanner (iOS) error codes (OS-PLUG-BARC-xxxx). */
const CANCELLED = 'OS-PLUG-BARC-0006';
const DENIED = 'OS-PLUG-BARC-0007';

/** PairQrScanner (Android) rejection codes. */
const ANDROID_CANCELLED = 'CANCELLED';

export async function scanPairQr(labels: { instructions: string; cancel: string }): Promise<PairScan> {
    if (isAndroid()) return scanAndroid();
    // Loaded on tap only: the camera plugin stays out of the start-up bundle.
    const { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } = await import('@capacitor/barcode-scanner');
    try {
        const res = await CapacitorBarcodeScanner.scanBarcode({
            hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
            scanInstructions: labels.instructions,
            cancelButtonAccessibilityLabel: labels.cancel,
        });
        const code = pairCodeFromScan(res.ScanResult ?? '');
        return code ? { kind: 'code', code } : { kind: 'notPairing' };
    } catch (e) {
        const code = (e as { code?: string } | null)?.code;
        if (code === CANCELLED) return { kind: 'cancelled' };
        if (code === DENIED) return { kind: 'denied' };
        return { kind: 'error' };
    }
}

async function scanAndroid(): Promise<PairScan> {
    try {
        const { value } = await PairQrScanner.scan();
        const code = pairCodeFromScan(value ?? '');
        return code ? { kind: 'code', code } : { kind: 'notPairing' };
    } catch (e) {
        const code = (e as { code?: string } | null)?.code;
        return code === ANDROID_CANCELLED ? { kind: 'cancelled' } : { kind: 'error' };
    }
}
