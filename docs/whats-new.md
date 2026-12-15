# What's new (changelog for users)

The changelog users read is public at **shiftella.app/updates** (linked in the landing header and footer) and inside the app at **/whats-new** (System → What's new). Signed-in visitors of `/updates` are sent to `/whats-new`.

## Every release

1. Write the GitHub Release notes as usual.
2. Add a post at the **top** of `UPDATES` in `src/features/updates/updatesContent.ts`:
   - `version`, `date` (Prague day), `codename` for a 1.x.0 town release;
   - CZ / EN / SK / UA texts with the same items in the same order (`new` / `improved` / `fixed`);
   - written for users: what changed for them, using the real button and page names;
   - no internals (PRs, database, CI) and **no prices**: the Android and iPhone apps show this page too.
3. `updates.test.ts` fails when the newest post isn't for the current minor version, when languages differ or when a price slips in.

A patch with nothing user-visible needs no post. Small patches can be added to the items of their minor's post instead.

## Badge

The menu item shows how many posts this device hasn't seen (`localStorage` key `shiftella.updatesSeen`); opening the page clears it. A device that never opened it starts at the current release, so new users get no badge for old history.
