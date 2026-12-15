# What's new (changelog for users)

The changelog users read is in three places, all from the same source:

- **In the app:** Announcements → **What's new** tab (`/announcements?tab=updates`; `/whats-new` redirects there). The Announcements menu badge also counts releases this device hasn't seen.
- **On the website:** **shiftella.app/updates**, linked in the landing header and footer and listed in the sitemap. Signed-in visitors are sent to the in-app tab, keeping a `#v1-16-1` anchor.
- **In the repository:** `CHANGELOG.md`, generated from the English posts.

## Files

- `src/features/updates/updatesMeta.ts` — the release list: version, Prague date, town name (1.x.0 only). It is small because the menu badge imports it on every page.
- `src/features/updates/posts/{en,cs,sk,uk}.ts` — the texts, one file per language, keyed by version. Each language is its own chunk and loads only when the page opens in that language, so the app doesn't grow with the history.

## Every release

1. Write the GitHub Release notes as usual.
2. Add the release at the **top** of `UPDATE_LIST`, and its post to **all four** language files:
   - written for users: what changed for them, using the real button and page names from the translation files;
   - the same items in the same order (`n` new / `i` improved / `f` fixed) in every language;
   - no internals (PRs, database, CI, repository) and **no prices**: the Android and iPhone apps show this page too.
3. Regenerate the changelog: `UPDATE_CHANGELOG=1 npx vitest run src/features/updates`.
4. Bump the version badge in `README.md`.

A release with nothing users can see gets no entry. `updates.test.ts` fails when the newest entry isn't for the current minor version, a language is missing a release or differs in items, a price slips in, or `CHANGELOG.md` is out of date.

## Badge

How many releases this device hasn't seen (`localStorage` key `shiftella.updatesSeen`); opening the tab clears it. A device that never opened it starts at the current release, so new users get no badge for old history.
