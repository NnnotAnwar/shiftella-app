import { useState } from 'react';
import { Input } from '@shared/components/Input';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { czechHolidays, holidayWork, monthlyFund, weekdayOf, type Year } from '@/seo/law';
import { fill } from '@features/landing/landingContent';
import { DOCS, holidayName } from '../docsContent';
import { DocsText } from '../DocsText';
import { docsFormat } from '../format';
import { Bullets, Field, ProseSection, ResultCard, YearSwitch } from './toolUi';
import { defaultYear } from './year';

const TH = 'px-2 py-2 sm:px-3 text-left text-caption font-semibold text-ink-soft dark:text-slate-400';
const TD = 'px-2 py-2 align-top sm:px-3';
const NUM = 'text-right tabular-nums';

/**
 * --- HOLIDAYS & WORKING-TIME FUND (/docs/holidays) ---
 * Czech public holidays with the shop-closing rule, the Monday–Friday fund per
 * month, and a small "worked on a holiday" calculator. Data from src/seo/law.ts.
 * On phones every value stays: the shop rule and the weekday-holiday count move
 * under the name instead of being dropped with their columns.
 */
export function HolidaysTool() {
    const { language } = usePreferences();
    const c = DOCS[language];
    const h = c.holidays;
    const f = docsFormat(language);
    const [year, setYear] = useState<Year>(defaultYear);
    const [hours, setHours] = useState('8');
    const [rate, setRate] = useState('200');

    const fund = monthlyFund(year);
    const sum = fund.reduce((s, m) => ({ weekdays: s.weekdays + m.weekdays, holidays: s.holidays + m.holidays, workingDays: s.workingDays + m.workingDays }), {
        weekdays: 0,
        holidays: 0,
        workingDays: 0,
    });
    const work = holidayWork(Number(hours.replace(',', '.')) || 0, Number(rate.replace(',', '.')) || 0);

    return (
        <div>
            <YearSwitch value={year} onChange={setYear} label={c.dpp.year} />

            <section className="mt-4" aria-labelledby="hol-title">
                <h2 id="hol-title" className="font-display text-lg font-bold tracking-tight text-ink dark:text-white">
                    {fill(h.holidaysTitle, { year })}
                </h2>
                <div className="glass mt-2.5 overflow-hidden rounded-2xl">
                    <table className="w-full text-meta">
                        <thead className="border-b border-ink/5 dark:border-white/6">
                            <tr>
                                <th scope="col" className={TH}>{h.date}</th>
                                <th scope="col" className={TH}>{h.name}</th>
                                <th scope="col" className={`${TH} hidden sm:table-cell`}>{h.shops}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/5 dark:divide-white/6">
                            {czechHolidays(year).map((d) => {
                                const wd = weekdayOf(d.date);
                                const weekend = wd === 0 || wd === 6;
                                return (
                                    <tr key={d.date} className={weekend ? 'text-ink-soft dark:text-slate-400' : 'text-ink dark:text-slate-100'}>
                                        <td className={`${TD} whitespace-nowrap tabular-nums`}>
                                            {f.date(d.date)}
                                            <span className="block text-caption text-ink-soft dark:text-slate-400">
                                                {f.weekday(d.date)}
                                                {weekend && ` · ${h.weekend}`}
                                            </span>
                                        </td>
                                        <td className={TD}>
                                            {holidayName(c, d.name)}
                                            <span className="block text-caption text-ink-soft sm:hidden dark:text-slate-400">
                                                {h.shops}: {h.shopsState[d.shops]}
                                            </span>
                                        </td>
                                        <td className={`${TD} hidden sm:table-cell`}>{h.shopsState[d.shops]}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="mt-8" aria-labelledby="fund-title">
                <h2 id="fund-title" className="font-display text-lg font-bold tracking-tight text-ink dark:text-white">
                    {fill(h.fundTitle, { year })}
                </h2>
                <p className="mt-2 text-body leading-relaxed text-ink-soft dark:text-slate-300">{h.fundText}</p>
                <div className="glass mt-3 overflow-hidden rounded-2xl">
                    <table className="w-full text-meta">
                        <thead className="border-b border-ink/5 dark:border-white/6">
                            <tr>
                                <th scope="col" className={TH}>{h.month}</th>
                                <th scope="col" className={`${TH} ${NUM}`}>{h.workdays}</th>
                                <th scope="col" className={`${TH} ${NUM}`}>{h.fund40}</th>
                                <th scope="col" className={`${TH} ${NUM} hidden sm:table-cell`}>{h.fund40paid}</th>
                                <th scope="col" className={`${TH} ${NUM}`}>{h.fund375}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/5 text-ink dark:divide-white/6 dark:text-slate-100">
                            {[...fund.map((m) => ({ label: f.month(m.month), m })), { label: h.total, m: sum }].map(({ label, m }, i) => (
                                <tr key={label} className={i === 12 ? 'font-semibold' : undefined}>
                                    <th scope="row" className={`${TD} text-left font-medium`}>
                                        <span className="first-letter:uppercase">{label}</span>
                                        {/* Below sm the "with holidays" column is folded into this line. */}
                                        <span className="block text-caption font-normal text-ink-soft dark:text-slate-400">
                                            {m.holidays > 0 ? fill(h.holidaysOnWeekdays, { n: m.holidays }) : ''}
                                            <span className="sm:hidden">
                                                {m.holidays > 0 ? ' · ' : ''}
                                                {h.fund40paid}: {f.hours(m.weekdays * 8)}
                                            </span>
                                        </span>
                                    </th>
                                    <td className={`${TD} ${NUM}`}>{m.workingDays}</td>
                                    <td className={`${TD} ${NUM}`}>{m.workingDays * 8}</td>
                                    <td className={`${TD} ${NUM} hidden sm:table-cell`}>{m.weekdays * 8}</td>
                                    <td className={`${TD} ${NUM}`}>{f.num(m.workingDays * 7.5)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <ProseSection title={h.workTitle}>
                <Bullets items={h.work.map((p) => <DocsText key={p} text={p} />)} />
            </ProseSection>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="glass grid gap-3 rounded-2xl p-4">
                    <Field label={h.calcHours}>
                        <Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
                    </Field>
                    <Field label={h.calcRate}>
                        <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
                    </Field>
                </div>
                <ResultCard
                    title={h.workTitle}
                    rows={[
                        [h.calcTimeOff, f.hours(work.timeOffHours)],
                        [h.calcOr, f.czk(work.supplementInstead)],
                    ]}
                >
                    <p className="mt-2 text-caption text-ink-soft dark:text-slate-400">{h.calcNote}</p>
                </ResultCard>
            </div>
        </div>
    );
}
