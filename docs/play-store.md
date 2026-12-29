# Google Play release

Everything needed to put the Android app (`com.shiftella.app`) on Google Play:
the upload key, the signed bundle, the store listing and the Play Console
"App content" answers. The listing texts and graphics live in
[`store/play/`](../store/play/).

> Steps marked **owner** need the owner's Google / GitHub account and secrets.
> Never paste passwords or keys into chat, an issue or a commit.

---

## 1. Upload key (owner, once)

Play App Signing holds the real app-signing key; we only sign uploads with an
**upload key**. If the upload key is ever lost or leaked, the owner can ask Play
support to reset it (Play Console → Test and release → App integrity), so it is
not the end of the app, but keep it safe anyway.

```bash
brew install openjdk@21
"$(brew --prefix openjdk@21)/bin/keytool" -genkeypair -v \
  -keystore ~/shiftella-upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` asks for a password (PKCS12: the key and the keystore share it) and a
name; your name and country `CZ` are enough. Keep `~/shiftella-upload.jks`
and its password in the password manager, plus one offline copy, and never
move the file into the repo folder.

## 2. GitHub secrets (owner, once)

The Production environment is limited to `master`, so only master builds can sign.

```bash
base64 -i ~/shiftella-upload.jks | gh secret set ANDROID_KEYSTORE_BASE64 --env Production
gh secret set ANDROID_KEYSTORE_PASSWORD --env Production   # prompts; type the password
gh secret set ANDROID_KEY_ALIAS --env Production --body upload
```

`GOOGLE_SERVICES_JSON` (repository secret) is already set; see the README.

## 3. Build the bundle

```bash
gh workflow run android-debug-apk.yml --ref master -f target=production -f package=aab-release
```

Actions → **Android build** → the run → artifact `shiftella-production-<version>-<sha>`
holds the `.aab`. The workflow refuses an unsigned bundle.

- `versionCode` comes from `package.json` (`1.14.10` → `1014010`). Play accepts
  each code once, so **every upload needs a version bump** (a patch release is fine).
- The bundle talks to prod Supabase and ships the current `master` web build.
- **Size and reach** (1.16.4): R8 is on for release (`minifyEnabled` +
  `shrinkResources`); the R8 mapping rides inside the `.aab`
  (`BUNDLE-METADATA/…/proguard.map`), so Play shows no "deobfuscation file"
  warning and decodes crashes by itself. minSdk 24 (Android 7, Capacitor's
  floor), no `CAMERA` permission, no required hardware — the kiosk QR scan uses
  the Google code scanner in Play services (docs/kiosk.md). 1.16.3 → 1.16.4:
  `.aab` 26 MB → 6.8 MB, DEX 33.7 MB → 2.3 MB. Before each upload, check Play's
  "Changes to your supported devices": no devices should drop out.
  Libraries can add implied features: the code scanner's helper activity is
  locked to portrait, which made `android.hardware.screen.portrait` required
  in 1.16.4 (23 tablets, TVs and cars dropped). The manifest declares
  `screen.portrait` and `touchscreen` as `required="false"`; the bundle's
  "Features" in Play should read only `android.hardware.faketouch` or nothing.

## 4. Store listing (Play Console → Grow users → Store presence → Main store listing)

Default language: **Czech (cs-CZ)**; add translations **English (en-US)**,
**Slovak (sk)**, **Ukrainian (uk)**. For each language copy from
`store/play/<locale>/`:

| Field | File | Limit |
| --- | --- | --- |
| App name | `title.txt` | 30 |
| Short description | `short_description.txt` | 80 |
| Full description | `full_description.txt` | 4000 |
| Phone screenshots | `phone/1-…8-*.png` (1080×1920) | 2–8 |
| Feature graphic | `feature-graphic.png` (1024×500) | 1 |
| App icon | `store/play/icon-512.png` (shared) | 512×512 |

Regenerate the images (fake backend, invented Prague café, no real people):

```bash
for l in cs en sk uk; do
  loc=$(case $l in cs) echo cs-CZ;; en) echo en-US;; *) echo $l;; esac)
  python3 tools/screenshots/run.py --play --lang $l --out store/play/$loc/phone
  python3 tools/screenshots/run.py --feature --lang $l --out store/play/$loc
done
python3 tools/screenshots/play_graphics.py
```

Category: **Business**. Tags: shift scheduling, time tracking, employee
management. Contact email: `support@shiftella.app`; website `https://shiftella.app`.

## 5. App content (Play Console → Policy → App content)

| Section | Answer |
| --- | --- |
| Privacy policy | `https://shiftella.app/privacy` |
| App access | **Some functionality is restricted.** Add the review account (see below) with the note: "Sign in with these credentials. The organization has demo data (an invented café). The owner role sees every feature." |
| Ads | **No**, the app has no ads |
| Content rating | Category **All other app types / Utility, productivity, communication**. Violence, sexuality, language, drugs, gambling, horror: all **No**. "Users can interact or exchange content": **Yes** (team announcements, notes, requests inside an employer's organization). Shares user location: **No**. Digital purchases in the app: **No**. Expected result: PEGI 3 / Everyone, "Users interact". |
| Target audience | **18 and over** only. Not designed for children; not in the Families program. |
| News app | No |
| Government app | No |
| Financial features | None |
| Health apps | "My app doesn't have any health features" (health certificates are stored only as HR documents; nothing is measured or advised) |
| Advertising ID | **No** (the manifest removes `AD_ID`) |
| Data safety | See section 6 |

**Review account (owner):** on prod, create a separate owner account (e.g. a
`+review` alias of the support mailbox) with its own organization and fill it
with demo data (`seed_demo_data`, run as that account; the setup card on Home only
opens the browser demo). The free beta unlocks every feature.
Enter its email and password directly in Play Console. Do not reuse a real
person's account.

## 6. Data safety

Collected: **Yes**. Shared with third parties: **No**. Google counts processors
acting for us (Supabase, Hetzner, Resend, Firebase) as "service providers", not
sharing; Telegram is sent only when the user links it (user-initiated, exempt).

- Encrypted in transit: **Yes** (HTTPS only).
- Users can request deletion: **Yes**, in the app (Settings → Delete account) and at
  **`https://shiftella.app/delete-account`** (the "delete account URL").
- Independent security review: No.

| Category → type | Collected | Optional | Purpose |
| --- | --- | --- | --- |
| Personal info → Name | Yes | No | App functionality, Account management |
| Personal info → Email address | Yes | No | App functionality, Account management, Developer communications (service emails) |
| Personal info → Phone number (optional contact in the profile) | Yes | Yes | App functionality |
| Personal info → User IDs | Yes | No | App functionality, Account management |
| Financial info → Other financial info (hourly rate, pay data) | Yes | Yes | App functionality |
| Health and fitness → Health info (sick-day type absences, health certificates) | Yes | Yes | App functionality |
| Messages → Other in-app messages (notes, announcements, requests) | Yes | Yes | App functionality |
| Photos and videos → Photos (document photos) | Yes | Yes | App functionality |
| Files and docs | Yes | Yes | App functionality |
| App info and performance → Diagnostics (app version and browser info sent with in-app feedback) | Yes | Yes | App functionality |
| App info and performance → Crash logs (anonymous error reports: error text, place in the code, page, platform, versions; no account or device ID) | Yes | No | App functionality, Analytics |
| Device or other IDs (push token) | Yes | Yes | App functionality |
| App activity → App interactions (app opens: day, platform, app and system version, country, signed in or not; a device is recognised only within one day by a salted hash) | Yes | No | Analytics |
| Location, contacts, calendar, web history, audio, other app activity, purchase history | **No** | | |

The form in Play Console matches this table since 2026-12-28 (phone number, crash logs and
app interactions were added then). A new row here goes into the form together with the first
Android build that ships it.

None of it is used for advertising or sold. Processing is not ephemeral (it is
stored until deleted). Keep this table in step with the Privacy Policy
(`src/features/legal/legalContent.ts`): a new data flow means updating both.

## 7. Payments

Play requires Google Play Billing for digital subscriptions bought **inside**
the app. Until that is decided, the Android app must not sell or link to
checkout: no price list, no "Upgrade" button leading to Stripe. During the free
beta nothing is sold, so the first release is fine. Before the beta ends, either
keep billing web-only (the Android app shows no purchase path) or add Play Billing.

## 8. Testing track and release

1. Internal testing first: upload the `.aab`, add yourself, install from the Play link.
2. Closed testing: personal accounts need **12+ testers opted in for 14 days in a row**
   before production access (plan and invite texts: the "Shiftella — closed test" doc).
3. Apply for production in Play Console, then release (countries: Czechia, Slovakia
   to start).

**Live since 2026-12-28** with 1.17.10 in Czechia and Slovakia: <https://play.google.com/store/apps/details?id=com.shiftella.app>
(`GOOGLE_PLAY_URL` in `src/shared/brand.ts`; linked from the landing page, /docs, Help
and the static Czech pages). A new version goes to Production the same way as to the
closed test. When countries are added, update the "Czechia and Slovakia" wording in the
landing FAQ and the `install-app` help article.
