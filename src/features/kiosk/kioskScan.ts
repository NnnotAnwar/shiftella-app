import { Capacitor } from '@capacitor/core';
import { pairCodeFromScan } from './kioskLogic';

/**
 * --- PAIRING QR SCAN (native app only) ---
 * The camera scanner is @capacitor/barcode-scanner (official Capacitor plugin:
 * its own full-screen camera view, asks for the camera permission itself). The
 * web build hides the button: a browser tablet opens the QR link with its own
 * camera app instead, and the plugin's web fallback is never loaded.
 */
export const canScanPairQr = (): boolean =>
    Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('CapacitorBarcodeScanner');

export type PairScan =
    | { kind: 'code'; code: string }
    /** Closed the camera: nothing to say. */
    | { kind: 'cancelled' }
    /** No camera permission. */
    | { kind: 'denied' }
    /** A QR, but not a pairing one. */
    | { kind: 'notPairing' }
    | { kind: 'error' };

/** Plugin error codes (OS-PLUG-BARC-xxxx), the same on Android and iOS. */
const CANCELLED = 'OS-PLUG-BARC-0006';
const DENIED = 'OS-PLUG-BARC-0007';

export async function scanPairQr(labels: { instructions: string; cancel: string }): Promise<PairScan> {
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
