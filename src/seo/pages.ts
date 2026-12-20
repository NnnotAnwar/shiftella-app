/**
 * The static public pages (Czech): free tools and short guides for small teams.
 * One list for the Vite build inputs (vite.config.ts), the sitemap test and the
 * header links. `file` is the HTML entry in the repo root; `path` is its URL.
 */
export interface SeoPage {
    file: string;
    path: string;
    /** Short label for menus and the hub page. */
    label: string;
}

export const SEO_PAGES: SeoPage[] = [
    { file: 'nastroje/index.html', path: '/nastroje/', label: 'Nástroje a průvodce' },
    { file: 'nastroje/kalkulacka-dpp.html', path: '/nastroje/kalkulacka-dpp.html', label: 'Kalkulačka DPP' },
    { file: 'nastroje/svatky-a-fond-pracovni-doby.html', path: '/nastroje/svatky-a-fond-pracovni-doby.html', label: 'Svátky a fond pracovní doby' },
    { file: 'nastroje/sablona-rozpis-smen.html', path: '/nastroje/sablona-rozpis-smen.html', label: 'Šablona rozpisu směn' },
    { file: 'pruvodce/prestavky-a-odpocinek.html', path: '/pruvodce/prestavky-a-odpocinek.html', label: 'Přestávky a odpočinek' },
    { file: 'pruvodce/rozvrh-smen-predem.html', path: '/pruvodce/rozvrh-smen-predem.html', label: 'Rozvrh směn předem' },
    { file: 'pruvodce/excel-nebo-aplikace.html', path: '/pruvodce/excel-nebo-aplikace.html', label: 'Excel, nebo aplikace?' },
];

export const SITE = 'https://shiftella.app';
