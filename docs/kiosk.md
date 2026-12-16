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

## Members' PIN

- **Where:** Settings → **Kiosk** → Kiosk PIN (`KioskPinCard` in
  `src/features/settings/SettingsPage.tsx`) — set / change your own 4–6 digit PIN.
  A manager with Team "change" over a member resets theirs on that member's
  **Profile** (same card, reset only; `clear_kiosk_pin`). The tablet's "No PIN"
  help (`kiosk.noPinHelp`) and the help-centre article point to Settings.
- **Home reminder:** one compact line, "Set your kiosk PIN" (`KioskPinNudge`,
  under the rota read-confirmation line). One tap opens Settings with the PIN
  form already open (router state `KIOSK_PIN_FOCUS`); saving the PIN invalidates
  the query, so the line disappears at once. Not dismissible.
- **When it shows:** `kiosk_pin_needed()`
  (`20261215190000_kiosk_pin_nudge.sql`, `SECURITY DEFINER`, no parameters,
  `auth.uid()` only, `authenticated` + `service_role`) is true only when the
  member has no PIN, isn't a Superadmin, the org's plan has
  `attendanceControl`, and a **paired, non-revoked tablet at a live location**
  would list them — the people rule of `kiosk_info`: that location's roster if
  it has one, otherwise everybody in the organization. The app also skips the
  call for Superadmins and on plans without the kiosk.
- Smoke test: `supabase/tests/kiosk_smoke.sql` (PIN set / cleared, off the
  roster, no session, every tablet revoked, no `anon` grant).
- Demo / e2e: the fake backend has one paired tablet in Karlín; David
  (`localStorage['demo-user'] = 'david'`) is on its roster without a PIN, so he
  sees the line.

## Live updates

The tablet has no signed-in user, so it cannot read table changes through
Realtime. Instead, triggers on `shifts`, `scheduled_shifts` and
`member_kiosk_pin` send an empty `changed` broadcast on the public topic
`kiosk:<location_id>` of each location with a paired tablet
(`20261216120000_kiosk_realtime_ping.sql`). The tablet listens on its own
location, plus every location on an organization-wide board
(`useKioskLive`), and refetches `kiosk_info` / `kiosk_board` through its device
token. The message has no payload: knowing a location's UUID tells a listener
only *that* something changed there, never who or what. Polling (30 s board,
60 s info) stays as the fallback.

The kiosk screen is pinned to the display (no page scroll; only a long name
grid or Today list scrolls inside its area) and keeps clear of the status bar
and home indicator when it runs from the Home Screen or the native app.

## QR scan in the app

- **Android: the app's own `PairQrScanner` plugin**
  (`android/app/src/main/java/com/shiftella/app/PairQrScannerPlugin.java`,
  registered in `MainActivity`) — the Google code scanner from Play services
  (`com.google.android.gms:play-services-code-scanner`). Google's own camera
  screen ("Scanned by Google on behalf of Shiftella"): **no `CAMERA`
  permission**, no camera/ML libraries in the app, minSdk stays at
  Capacitor's floor (24, Android 7). The scanner module is downloaded by Play
  services at install time (`com.google.mlkit.vision.DEPENDENCIES = barcode_ui`
  in the manifest); if it isn't there yet, the plugin asks for it and opens the
  scanner when it arrives. Devices without Play services: the scan fails with a
  short message, typing the code works.
- **iOS: `@capacitor/barcode-scanner` 3.1.6** (official Capacitor plugin,
  Capacitor 8; pinned — 3.1.7+ needs Capacitor 9). It ships a `Package.swift`,
  so the iOS app (Swift Package Manager, `ios/App/CapApp-SPM`) gets it.
  `NSCameraUsageDescription` (Info.plist + the four `InfoPlist.strings`)
  mentions the QR scan. It is **left out of the Android build**
  (`capacitor.config.ts` → `android.includePlugins`): on Android it pulled in
  CameraX, ML Kit and Compose (+10 MB), forced minSdk 26 and made Play treat
  the camera as required. `src/shared/native/androidReach.test.ts` keeps the
  plugin list, minSdk and "no camera" in check — **add every new Capacitor
  plugin to `android.includePlugins`**.
- `src/features/kiosk/kioskScan.ts` picks the plugin by platform and loads the
  iOS one on tap only; the web build hides the button. `pairCodeFromScan`
  (kioskLogic.ts, unit-tested) accepts the full pairing link (any origin, also
  the demo's `#/kiosk?code=`) or the bare code (`ABCD-2345`); any other QR says
  "not a kiosk pairing code" and nothing is sent to the server.
- Cancel says nothing; a denied camera permission (iOS) and other failures show
  a short message — typing the code always still works.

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
