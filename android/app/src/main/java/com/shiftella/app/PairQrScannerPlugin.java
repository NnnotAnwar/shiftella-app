package com.shiftella.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.moduleinstall.InstallStatusListener;
import com.google.android.gms.common.moduleinstall.ModuleInstall;
import com.google.android.gms.common.moduleinstall.ModuleInstallClient;
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest;
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Kiosk pairing QR scan on Android (src/features/kiosk/kioskScan.ts).
 *
 * Uses the Google code scanner from Play services instead of a bundled camera
 * library: the scanner UI and model live in Play services (downloaded once,
 * see the barcode_ui meta-data in AndroidManifest.xml), so the app needs no
 * CAMERA permission, does not require a camera, stays small and runs on
 * every Android version the app supports.
 *
 * If Play services hasn't downloaded the scanner yet (a fresh device, the
 * first tap right after install), scan() asks for it and opens the scanner
 * once it is there, instead of failing.
 *
 * scan() resolves { value } with the raw QR text; rejects with code
 * CANCELLED when the person closes the scanner, FAILED otherwise.
 */
@CapacitorPlugin(name = "PairQrScanner")
public class PairQrScannerPlugin extends Plugin {

    @PluginMethod
    public void scan(PluginCall call) {
        GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .enableAutoZoom()
            .build();
        GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(getActivity(), options);
        ModuleInstallClient modules = ModuleInstall.getClient(getContext());
        modules
            .areModulesAvailable(scanner)
            .addOnSuccessListener(r -> {
                if (r.areModulesAvailable()) startScan(call, scanner);
                else installThenScan(call, scanner, modules);
            })
            .addOnFailureListener(e -> fail(call, e));
    }

    private void installThenScan(PluginCall call, GmsBarcodeScanner scanner, ModuleInstallClient modules) {
        AtomicBoolean done = new AtomicBoolean(false);
        InstallStatusListener listener = new InstallStatusListener() {
            @Override
            public void onInstallStatusUpdated(ModuleInstallStatusUpdate update) {
                int state = update.getInstallState();
                if (state == ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED) {
                    modules.unregisterListener(this);
                    if (done.compareAndSet(false, true)) getActivity().runOnUiThread(() -> startScan(call, scanner));
                } else if (
                    state == ModuleInstallStatusUpdate.InstallState.STATE_FAILED ||
                    state == ModuleInstallStatusUpdate.InstallState.STATE_CANCELED
                ) {
                    modules.unregisterListener(this);
                    if (done.compareAndSet(false, true)) call.reject("Scanner download failed", "FAILED");
                }
            }
        };
        ModuleInstallRequest request = ModuleInstallRequest.newBuilder().addApi(scanner).setListener(listener).build();
        modules
            .installModules(request)
            .addOnSuccessListener(r -> {
                if (r.areModulesAlreadyInstalled()) {
                    modules.unregisterListener(listener);
                    if (done.compareAndSet(false, true)) startScan(call, scanner);
                }
            })
            .addOnFailureListener(e -> {
                modules.unregisterListener(listener);
                if (done.compareAndSet(false, true)) fail(call, e);
            });
    }

    private void startScan(PluginCall call, GmsBarcodeScanner scanner) {
        scanner
            .startScan()
            .addOnSuccessListener(barcode -> {
                JSObject result = new JSObject();
                result.put("value", barcode.getRawValue() == null ? "" : barcode.getRawValue());
                call.resolve(result);
            })
            .addOnCanceledListener(() -> call.reject("Scan cancelled", "CANCELLED"))
            .addOnFailureListener(e -> fail(call, e));
    }

    private static void fail(PluginCall call, Exception e) {
        call.reject(e.getMessage() == null ? "Scan failed" : e.getMessage(), "FAILED", e);
    }
}
