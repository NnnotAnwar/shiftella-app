/** The DPP calculator on /nastroje/kalkulacka-dpp.html (form → live results). */
import { dpp, fmtDate, fmtKc, fmtNumber, YEARS, type Year } from './law';

const form = document.querySelector<HTMLFormElement>('#dpp-form');
const out = document.querySelector<HTMLElement>('#dpp-result');

function num(name: string) {
    const el = form?.elements.namedItem(name) as HTMLInputElement | null;
    const v = Number((el?.value ?? '').replace(',', '.'));
    return Number.isFinite(v) ? v : 0;
}

function set(id: string, text: string) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

function render() {
    if (!form || !out) return;
    const yearEl = form.elements.namedItem('year') as HTMLSelectElement;
    const year = (Number(yearEl.value) as Year) ?? YEARS[0];
    const fromEl = form.elements.namedItem('from') as HTMLInputElement;
    // The plan runs to 31 December of the chosen year: keep the start inside it.
    fromEl.min = `${year}-01-01`;
    fromEl.max = `${year}-12-31`;
    if (!fromEl.value.startsWith(String(year))) fromEl.value = `${year}-01-01`;
    const from = fromEl.value;
    const r = dpp({ year, workedHours: num('worked'), hoursPerWeek: num('perWeek'), hourlyRate: num('rate'), from });

    set('r-remaining', `${fmtNumber(r.remainingHours)} h`);
    set('r-planned', `${fmtNumber(r.plannedHours)} h`);
    set('r-limit', r.limitReachedOn ? fmtDate(r.limitReachedOn, true) : 'letos ne');
    set('r-monthly', fmtKc(r.monthlyPay));
    set('r-threshold', fmtKc(r.threshold));
    set('r-max', r.maxHoursUnderThreshold === null ? '–' : `${fmtNumber(r.maxHoursUnderThreshold)} h`);

    const hours = document.getElementById('r-hours-note');
    if (hours) {
        hours.dataset.tone = r.overLimitHours > 0 ? 'warn' : 'ok';
        hours.textContent =
            r.overLimitHours > 0
                ? `Plán přesáhne limit 300 hodin o ${fmtNumber(r.overLimitHours)} h. Zbytek práce je potřeba převést na DPČ nebo pracovní poměr, případně ho rozdělit jinak.`
                : 'Plán se do konce roku vejde do limitu 300 hodin u jednoho zaměstnavatele.';
    }
    const ins = document.getElementById('r-insurance-note');
    if (ins) {
        ins.dataset.tone = r.insured ? 'warn' : 'ok';
        ins.textContent = r.insured
            ? `Průměrný měsíc (${fmtKc(r.monthlyPay)}) dosáhne hranice ${fmtKc(r.threshold)}: z takového měsíce se platí sociální a zdravotní pojištění.`
            : `Průměrný měsíc (${fmtKc(r.monthlyPay)}) zůstane pod hranicí ${fmtKc(r.threshold)}: pojištění se z něj neplatí. Hlídejte jednotlivé měsíce, rozhoduje skutečná výplata.`;
    }
    const min = document.getElementById('r-min-note');
    if (min) {
        min.hidden = !r.belowMinimumWage;
        min.textContent = `Odměna je nižší než minimální mzda ${fmtNumber(r.minHourly)} Kč za hodinu (${year}). Na DPP se minimální mzda vztahuje také.`;
    }
}

form?.addEventListener('input', render);
form?.addEventListener('submit', (e) => {
    e.preventDefault();
    render();
});
// Default the start day to today when it falls in a covered year.
const fromEl = form?.elements.namedItem('from') as HTMLInputElement | null;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date()); // Prague's date, not UTC
if (fromEl && !fromEl.value && YEARS.some((y) => today.startsWith(String(y)))) fromEl.value = today;
render();
