/**
 * Build-time HTML for the static pages: the holiday list and the monthly
 * "fond pracovní doby" tables, written into the HTML by the `seoPages` plugin
 * (vite.config.ts) so they are readable without JavaScript. Pure strings.
 */
import { czechHolidays, fmtDate, fmtNumber, monthlyFund, MONTHS_CS, WEEKDAYS_CS, weekdayOf } from './law';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SHOPS = { open: 'otevřeno', closed: 'zavřeno', afternoon: 'od 12:00 zavřeno' } as const;

export function holidaysTable(year: number): string {
    const rows = czechHolidays(year)
        .map((h) => {
            const wd = weekdayOf(h.date);
            const weekend = wd === 0 || wd === 6;
            return `<tr${weekend ? ' class="text-ink-soft"' : ''}>
  <td class="whitespace-nowrap">${fmtDate(h.date)}<span class="block text-caption text-ink-soft">${WEEKDAYS_CS[wd]}${weekend ? ' · víkend' : ''}</span></td>
  <td>${esc(h.name)}<span class="block text-caption text-ink-soft sm:hidden">Obchody: ${SHOPS[h.shops]}</span></td>
  <td class="hidden whitespace-nowrap sm:table-cell">${SHOPS[h.shops]}</td>
</tr>`;
        })
        .join('\n');
    return `<table class="seo-table">
<caption class="sr-only">Státní a ostatní svátky ${year}</caption>
<thead><tr><th scope="col">Datum</th><th scope="col">Svátek</th><th scope="col" class="hidden sm:table-cell">Obchody nad 200 m²</th></tr></thead>
<tbody>
${rows}
</tbody></table>`;
}

export function fundTable(year: number): string {
    const months = monthlyFund(year);
    const row = (label: string, m: { weekdays: number; holidays: number; workingDays: number }, tag = 'td') =>
        `<tr><${tag}${tag === 'th' ? ' scope="row" class="text-left font-normal"' : ''}>${label}</${tag}>
  <td class="num">${m.weekdays}</td><td class="num">${m.holidays}</td><td class="num">${m.workingDays}</td>
  <td class="num">${m.workingDays * 8}</td><td class="num">${m.weekdays * 8}</td><td class="num">${fmtNumber(m.workingDays * 7.5)}</td></tr>`;
    const body = months.map((m) => row(MONTHS_CS[m.month - 1], m, 'th')).join('\n');
    const sum = months.reduce(
        (s, m) => ({ weekdays: s.weekdays + m.weekdays, holidays: s.holidays + m.holidays, workingDays: s.workingDays + m.workingDays }),
        { weekdays: 0, holidays: 0, workingDays: 0 },
    );
    return `<div class="overflow-x-auto"><table class="seo-table min-w-[36rem]">
<caption class="sr-only">Fond pracovní doby ${year} po měsících</caption>
<thead><tr><th scope="col">Měsíc</th><th scope="col" class="num">Po–Pá</th><th scope="col" class="num">Svátky v Po–Pá</th><th scope="col" class="num">Pracovní dny</th><th scope="col" class="num">Fond 40 h/týden</th><th scope="col" class="num">Včetně svátků</th><th scope="col" class="num">Fond 37,5 h/týden</th></tr></thead>
<tbody>
${body}
</tbody>
<tfoot>${row(`Celkem ${year}`, sum)}</tfoot>
</table></div>`;
}

/** `<!-- seo:holidays:2026 -->` / `<!-- seo:fund:2027 -->` → the table. */
export function expandTables(html: string): string {
    return html
        .replace(/<!--\s*seo:holidays:(\d{4})\s*-->/g, (_, y) => holidaysTable(Number(y)))
        .replace(/<!--\s*seo:fund:(\d{4})\s*-->/g, (_, y) => fundTable(Number(y)));
}
