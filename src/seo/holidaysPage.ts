/** The holiday-work calculator on /nastroje/svatky-a-fond-pracovni-doby.html. */
import { fmtKc, fmtNumber, holidayWork } from './law';

const form = document.querySelector<HTMLFormElement>('#holiday-form');

function num(name: string) {
    const el = form?.elements.namedItem(name) as HTMLInputElement | null;
    const v = Number((el?.value ?? '').replace(',', '.'));
    return Number.isFinite(v) ? v : 0;
}

function render() {
    if (!form) return;
    const r = holidayWork(num('hours'), num('average'));
    const set = (id: string, t: string) => {
        const el = document.getElementById(id);
        if (el) el.textContent = t;
    };
    set('h-timeoff', `${fmtNumber(r.timeOffHours)} h`);
    set('h-supplement', fmtKc(r.supplementInstead));
}

form?.addEventListener('input', render);
form?.addEventListener('submit', (e) => {
    e.preventDefault();
    render();
});
render();
