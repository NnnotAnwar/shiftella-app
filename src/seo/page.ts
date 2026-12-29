/**
 * Entry of every static public page (/nastroje/, /pruvodce/): the self-hosted
 * fonts and the shared styles. The page text is in the HTML; calculators add
 * their own module (dppPage.ts, holidaysPage.ts). The one thing this script does
 * is show the app link for the visitor's phone (partials/cta.html, `data-os`).
 */
import '@fontsource-variable/inter';
import '../fonts.css';
import './seo.css';
import { deviceOs } from '../shared/utils/deviceOs';

const os = deviceOs();
document.querySelectorAll<HTMLElement>('[data-os]').forEach((el) => {
    el.hidden = el.dataset.os !== os;
});
