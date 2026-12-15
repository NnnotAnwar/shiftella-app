# Kiosk tablet: getting there and pairing

The kiosk is the shared tablet at the entrance where staff clock in and out with
their PIN (`src/features/kiosk/`, public route `/kiosk`, no sign-in). A manager
makes a one-time pairing code + QR in **Edit location → Kiosk tablets → Add
tablet**; the QR carries `https://shiftella.app/kiosk?code=XXXXXXXX`. The
server side (RPCs, rate limits, tokens) is in [db-security.md](db-security.md#kiosk-rpcs-public-on-purpose).

## Ways in

| Where | How |
| --- | --- |
| Browser | open `shiftella.app/kiosk` and type the code, or scan the QR with the tablet's camera app (the link pairs by itself). |
| App, sign-in screen | **Use this tablet as a kiosk** (under "Open the demo") → `/kiosk`. In the demo build the same link stays in the demo (`#/kiosk`, hash routing). |
| App, pairing screen | type the code, or **Scan QR code** (native only) — the camera reads the QR and pairs at once. |
| App, QR via the system camera | Android App Link: the link opens the installed app at `/kiosk?code=…`. The code is **filled in, one tap pairs** — so a manager's own phone that opens a shared link never silently becomes a kiosk. |

A paired tablet opens straight into the kiosk on every app start (`KioskBoot` in
`src/App.tsx`); "Open the app instead" on the pairing screen goes back to sign-in.

## QR scan in the app

- Plugin: **`@capacitor/barcode-scanner` 3.1.6** (official Capacitor plugin,
  Capacitor 8; pinned — 3.1.7+ needs Capacitor 9). Chosen over
  `@capacitor-mlkit/barcode-scanning` because it ships a `Package.swift`, so the
  iOS app (Swift Package Manager, `ios/App/CapApp-SPM`) gets the scanner too.
- `src/features/kiosk/kioskScan.ts` loads the plugin on tap only; the web build
  hides the button. `pairCodeFromScan` (kioskLogic.ts, unit-tested) accepts the
  full pairing link (any origin, also the demo's `#/kiosk?code=`) or the bare
  code (`ABCD-2345`); any other QR says "not a kiosk pairing code" and nothing is
  sent to the server.
- Cancel says nothing; a denied camera permission and other failures show a
  short message — typing the code always still works.
- Android: `CAMERA` permission (asked on the first scan; `android.hardware.camera`
  not required) and **minSdk 26** (Android 8.0) — the plugin's minimum.
  iOS: `NSCameraUsageDescription` (Info.plist + the four `InfoPlist.strings`)
  now mentions the QR scan too.

## Android App Links

- `android/app/src/main/AndroidManifest.xml`: an `autoVerify` intent filter on
  `MainActivity` for `https://shiftella.app` with path prefix `/kiosk`.
- `src/App.tsx` → `AppLinkHandler`: the launch URL (cold start) and the
  `appUrlOpen` event (app already running) are routed with
  `kioskRouteFromLink` — only `https://shiftella.app/kiosk…`, everything else is
  left alone.
- `public/.well-known/assetlinks.json` (copied into `dist/` by Vite) names
  `com.shiftella.app` and the **Play App Signing** certificate SHA-256 from Play
  Console → Setup → App signing. If the signing key ever changes, or for a
  debug/upload-key build to verify, add that certificate's SHA-256 to the list.
- Serving: the edge Caddy (`deploy/hetzner/shiftella.caddy`) serves any file
  that exists in the release before the SPA fallback, with the type from the
  extension (`application/json`), no redirect, and the CSP header is irrelevant
  to a JSON fetch — so **no Caddy change** was needed. `deploy-hetzner.yml`
  ships `dist/` with `tar -C dist .`, which includes the dot-folder. The local
  E2E suite checks the file is served as JSON (`e2e/local/kiosk.spec.ts`).
- Check after a prod deploy:
  `curl -sI https://shiftella.app/.well-known/assetlinks.json` (200,
  `application/json`), then Google's
  [Statement List tester](https://developers.google.com/digital-asset-links/tools/generator),
  and on a device `adb shell pm get-app-links com.shiftella.app` (shiftella.app →
  `verified`). Android verifies when the app is installed/updated, so the file
  must be live **before** the release with this manifest reaches testers.
