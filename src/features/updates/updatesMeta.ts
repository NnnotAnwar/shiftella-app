/**
 * --- WHAT'S NEW: RELEASE LIST ---
 * Every release with something users can see, newest first: version, day and
 * town name. Small on purpose — the nav badge imports it on every page. The
 * texts live per language in ./posts/<lang>.ts and load only on the page.
 *
 * Releases with nothing visible to users (CI, database, repository) have no
 * entry. See docs/whats-new.md.
 */

export interface UpdateMeta {
    /** "1.16.1". Also the anchor: #v1-16-1. */
    version: string;
    /** Release day (Europe/Prague), YYYY-MM-DD. */
    date: string;
    /** Town name of a minor release (1.x.0, from 1.9); patches have none. */
    codename?: string;
}

export const UPDATE_LIST: readonly UpdateMeta[] = [
    { version: '1.16.1', date: '2026-12-15' },
    { version: '1.16.0', date: '2026-12-15', codename: 'Hradec' },
    { version: '1.15.9', date: '2026-12-14' },
    { version: '1.15.8', date: '2026-12-14' },
    { version: '1.15.7', date: '2026-12-14' },
    { version: '1.15.4', date: '2026-12-13' },
    { version: '1.15.2', date: '2026-12-13' },
    { version: '1.15.1', date: '2026-12-12' },
    { version: '1.15.0', date: '2026-12-10', codename: 'Gruna' },
    { version: '1.14.11', date: '2026-12-10' },
    { version: '1.14.10', date: '2026-11-25' },
    { version: '1.14.9', date: '2026-11-25' },
    { version: '1.14.8', date: '2026-11-25' },
    { version: '1.14.7', date: '2026-11-25' },
    { version: '1.14.6', date: '2026-11-25' },
    { version: '1.14.5', date: '2026-11-25' },
    { version: '1.14.4', date: '2026-11-25' },
    { version: '1.14.3', date: '2026-11-25' },
    { version: '1.14.2', date: '2026-11-25' },
    { version: '1.14.1', date: '2026-11-25' },
    { version: '1.14.0', date: '2026-11-25', codename: 'Frýdlant' },
    { version: '1.13.0', date: '2026-11-24', codename: 'Ejpovice' },
    { version: '1.12.0', date: '2026-11-22', codename: 'Děčín' },
    { version: '1.11.0', date: '2026-11-07', codename: 'Cheb' },
    { version: '1.10.0', date: '2026-11-06', codename: 'Beroun' },
    { version: '1.9.0', date: '2026-07-05', codename: 'Adamov' },
    { version: '1.8.0', date: '2026-07-02' },
    { version: '1.7.5', date: '2026-06-27' },
    { version: '1.7.4', date: '2026-06-27' },
    { version: '1.7.3', date: '2026-06-27' },
    { version: '1.7.2', date: '2026-06-27' },
    { version: '1.7.0', date: '2026-06-26' },
    { version: '1.6.6', date: '2026-06-26' },
    { version: '1.6.5', date: '2026-06-26' },
    { version: '1.6.4', date: '2026-06-26' },
    { version: '1.6.3', date: '2026-06-26' },
    { version: '1.6.2', date: '2026-06-26' },
    { version: '1.6.1', date: '2026-06-26' },
    { version: '1.6.0', date: '2026-06-26' },
    { version: '1.5.0', date: '2026-06-17' },
    { version: '1.4.0', date: '2026-06-17' },
    { version: '1.3.2', date: '2026-03-25' },
    { version: '1.3.0', date: '2026-03-24' },
    { version: '1.2.3', date: '2026-03-11' },
    { version: '1.2.2', date: '2026-03-05' },
    { version: '1.2.1', date: '2026-03-05' },
    { version: '1.1.0', date: '2026-03-02' },
    { version: '1.0.2', date: '2026-02-25' },
    { version: '1.0.0', date: '2026-02-23' },
];

/** The newest release in the list. */
export const LATEST_UPDATE = UPDATE_LIST[0];

/** URL anchor of a post: "1.16.1" → "v1-16-1". */
export const updateAnchor = (version: string) => `v${version.replace(/\./g, '-')}`;
