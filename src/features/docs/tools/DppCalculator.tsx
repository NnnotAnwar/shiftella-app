import { useState } from 'react';
import { Input } from '@shared/components/Input';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { DPP_HOURS_PER_YEAR, DPP_INSURANCE_THRESHOLD, MIN_WAGE, dpp, type Year } from '@/seo/law';
import { fill } from '@features/landing/landingContent';
import { DOCS } from '../docsContent';
import { DocsText } from '../DocsText';
import { docsFormat } from '../format';
import { Bullets, Field, Note, ProseSection, ResultCard, YearSwitch } from './toolUi';
import { defaultYear } from './year';

const toNumber = (s: string) => {
    const v = Number(s.replace(',', '.').replace(/\s/g, ''));
    return Number.isFinite(v) ? v : 0;
};

/**
 * --- DPP CALCULATOR (/docs/dpp-calculator) ---
 * The same maths as the Czech static page (src/seo/law.ts → dpp()), in the
 * reader's language: hours left of the 300-hour limit, the day it runs out,
 * and whether the average month reaches the insurance threshold.
 */
export function DppCalculator() {
    const { language } = usePreferences();
    const c = DOCS[language].dpp;
    const f = docsFormat(language);
    const [year, setYear] = useState<Year>(defaultYear);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date()); // Prague's date, not UTC (00:00–02:00 was yesterday)
    const [from, setFrom] = useState(today.startsWith(String(year)) ? today : `${year}-01-01`);
    const [worked, setWorked] = useState('0');
    const [perWeek, setPerWeek] = useState('8');
    const [rate, setRate] = useState('180');

    // The plan runs to 31 December of the chosen year: keep the start inside it.
    const start = from.startsWith(String(year)) ? from : `${year}-01-01`;
    const changeYear = (y: Year) => {
        setYear(y);
        setFrom(today.startsWith(String(y)) ? today : `${y}-01-01`);
    };
    const r = dpp({ year, workedHours: toNumber(worked), hoursPerWeek: toNumber(perWeek), hourlyRate: toNumber(rate), from: start });

    return (
        <div>
            <form className="glass grid gap-3 rounded-2xl p-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
                <div className="sm:col-span-2">
                    <span className="mb-1 block text-caption text-ink-soft dark:text-slate-400">{c.year}</span>
                    <YearSwitch value={year} onChange={changeYear} label={c.year} />
                </div>
                <Field label={c.worked}>
                    <Input inputMode="decimal" value={worked} onChange={(e) => setWorked(e.target.value)} />
                </Field>
                <Field label={c.from}>
                    <Input type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={start} onChange={(e) => e.target.value && setFrom(e.target.value)} />
                </Field>
                <Field label={c.perWeek}>
                    <Input inputMode="decimal" value={perWeek} onChange={(e) => setPerWeek(e.target.value)} />
                </Field>
                <Field label={c.rate}>
                    <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
                </Field>
                <p className="text-caption text-ink-soft sm:col-span-2 dark:text-slate-400">{c.privacy}</p>
            </form>

            <h2 className="sr-only">{c.result}</h2>
            <div aria-live="polite" className="mt-3 grid gap-3 md:grid-cols-2">
                <ResultCard
                    title={c.limitTitle}
                    rows={[
                        [c.remaining, f.hours(r.remainingHours)],
                        [c.planned, f.hours(r.plannedHours)],
                        [c.limitOn, r.limitReachedOn ? f.longDate(r.limitReachedOn) : c.notThisYear],
                    ]}
                >
                    <Note tone={r.overLimitHours > 0 ? 'warn' : 'ok'}>
                        {r.overLimitHours > 0 ? fill(c.overLimit, { h: f.hours(r.overLimitHours) }) : c.withinLimit}
                    </Note>
                </ResultCard>
                <ResultCard
                    title={c.insuranceTitle}
                    rows={[
                        [c.monthly, f.czk(r.monthlyPay)],
                        [c.threshold, f.czk(r.threshold)],
                        [c.maxUnder, r.maxHoursUnderThreshold === null ? '–' : f.hours(r.maxHoursUnderThreshold)],
                    ]}
                >
                    <Note tone={r.insured ? 'warn' : 'ok'}>
                        {fill(r.insured ? c.insured : c.notInsured, { pay: f.czk(r.monthlyPay), threshold: f.czk(r.threshold) })}
                    </Note>
                    {r.belowMinimumWage && <Note tone="warn">{fill(c.belowMin, { min: f.czkExact(r.minHourly), year })}</Note>}
                </ResultCard>
            </div>

            <ProseSection title={c.rulesTitle}>
                <Bullets
                    items={c.rules.map((rule) => (
                        <DocsText
                            text={fill(rule, {
                                hours: DPP_HOURS_PER_YEAR,
                                t2026: f.czk(DPP_INSURANCE_THRESHOLD[2026]),
                                t2027: f.czk(DPP_INSURANCE_THRESHOLD[2027]),
                                m2026: f.czkExact(MIN_WAGE[2026].hour),
                                m2027: f.czkExact(MIN_WAGE[2027].hour),
                            })}
                        />
                    ))}
                />
            </ProseSection>
            <ProseSection title={c.howTitle}>
                {c.how.map((p) => (
                    <p key={p}>{p}</p>
                ))}
            </ProseSection>
        </div>
    );
}
