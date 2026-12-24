# What's new (changelog for users)

The changelog users read is in three places:

- **In the app:** Announcements → **What's new** tab (`/announcements?tab=updates`; `/whats-new` redirects there). The Announcements menu badge also counts releases this device hasn't seen.
- **On the website:** **shiftella.app/updates**, linked in the landing header and footer and listed in the sitemap. Signed-in visitors are sent to the in-app tab, keeping a `#v1-16-1` anchor.
- **In the repository:** `CHANGELOG.md`, generated from the published posts.

## Where the posts live

The `app_updates` table, one row per release (`20261216090000_app_updates.sql`, which also seeded every release from 1.0.0 to 1.16.1):

- `version`, `released_on` (Prague day), `codename` (town name, x.y.0 only), `published`.
- `texts`: the post per language, `{"cs": {"title", "summary", "items": [{"kind": "new|improved|fixed", "text"}]}, "en": …, "sk": …, "uk": …}`.
- **Czech is required to publish.** A reader whose language is missing sees the Czech post, marked "In Czech".
- RLS: everyone (also signed out) reads published rows; the Superadmin also reads drafts and is the only one who writes.

A post reaches the web, Android and iPhone the moment it's published — no release or store build needed.

## Writing a post

The Superadmin writes them in the app: Announcements → What's new → **New post**, or the pencil on a post. The editor has the version, date and town name, then CZ / EN / SK / UA tabs (a dot marks a filled language; "Copy from Czech" starts a translation). "Published" off keeps a draft only the Superadmin sees. Delete is one tap with Undo.

Rules for the text:

- written for users: what changed for them, using the real button and page names from the translation files;
- no internals (PRs, database, CI, repository) and **no prices** — the Android and iPhone apps show this page too;
- a release with nothing users can see gets no post.

## Every release

1. Write the GitHub Release notes as usual.
2. Publish the release's post in all four languages (in the app, or as an `INSERT` into `app_updates`).
3. Regenerate the changelog: `npx jiti tools/update-changelog.ts` (reads the public URL and key from the environment, `.env` or `.env.local`; it prints which project it read — production and preprod must hold the same posts), commit `CHANGELOG.md` and `tools/screenshots/fake/appUpdates.ts` (the same command writes the demo's posts).
4. Bump the version badge in `README.md`.

## Badge

How many published releases this device hasn't seen (`localStorage` key `shiftella.updatesSeen`); opening the tab clears it. A device that never opened it starts at the current release, so new users get no badge for old history. The badge query reads only the versions; the full texts load when the tab opens.

## Demo / screenshots

The fake backend seeds the eight newest posts (`tools/screenshots/fake/appUpdates.ts`, written by the same command as the changelog; a test compares the two). `localStorage['demo-superadmin'] = '1'` shows the editor there.
