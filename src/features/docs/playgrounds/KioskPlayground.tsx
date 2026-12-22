import { useState, type ReactNode } from 'react';
import { ArrowLeftIcon, BackspaceIcon, CheckIcon, XIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatWeekdayDate } from '@shared/utils/date';
import { DEMO_KIOSK_PIN } from '@shared/demoBuild';
import { KIOSK_RESET_SECONDS, formatWorked, isValidPin, kioskErrorText, kioskGreeting, pressPinKey, type KioskGreeting, type PinKey } from '@features/kiosk/kioskLogic';
import { FOCUS, Outcome, Panel, type Tone } from './kit';
import { MIN, ORG, SIM, at, clock, fill, iso, locName, stepLabel } from './attendanceKit';

/**
 * --- PLAYGROUND: the kiosk at the entrance (article kiosk) ---
 * The kiosk tablet in Karlín, shrunk to fit the article: tap a name, type the
 * PIN (every sample PIN is the demo's 1234), clock in, clock out. Beside it,
 * what the server knows: who is at work, the wrong-PIN counters, the shifts.
 *
 * The screens, the PIN pad rules, the greeting and every error line come from
 * the app's own kioskLogic.ts. The server side (SQL kiosk_clock, migration
 * 20261215200000) is mirrored in `clockAt` below:
 *   • a wrong PIN counts per person and device; 5 within 15 min lock that name
 *     for 15 min (even the right PIN is refused until then); the right PIN
 *     clears the counter;
 *   • a PIN within 1 minute after clocking in is a double tap ("too soon"),
 *     nothing is recorded; the same within 1 minute after clocking out
 *     ("just out", migration 20261222160000) starts no new shift;
 *   • otherwise an open shift is closed (out), or a new one starts here (in);
 *     "worked" is the whole clocked time, in whole minutes.
 * The real kiosk returns to the names by itself after a few seconds; here
 * Done / Back does it, so the result stays readable.
 */

const LOC = 'karlin' as const;
const DAY_START = at(2026, 12, 14, 7, 58); // Monday 14 December 2026, 07:58
const STEPS = [1, 15, 240];
const MAX_FAILS = 5;
const LOCK_MIN = 15;

type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub';
const PEOPLE: { id: PersonId; name: string; first: string; hasPin: boolean }[] = [
    { id: 'eva', name: 'Eva Dvořáková', first: 'Eva', hasPin: true },
    { id: 'tomas', name: 'Tomáš Král', first: 'Tomáš', hasPin: true },
    { id: 'klara', name: 'Klára Horáková', first: 'Klára', hasPin: true },
    { id: 'jakub', name: 'Jakub Marek', first: 'Jakub', hasPin: false },
];
const person = (id: PersonId) => PEOPLE.find((p) => p.id === id)!;
const initials = (name: string) =>
    name
        .split(' ')
        .map((w) => w[0])
        .join('');

interface Shift {
    id: number;
    who: PersonId;
    in: number;
    out: number | null;
}
interface Attempts {
    fails: number;
    windowStart: number;
    lockedUntil: number | null;
}
type View =
    | { kind: 'grid' }
    | { kind: 'pin'; who: PersonId }
    | { kind: 'noPin'; who: PersonId }
    | { kind: 'result'; greeting: KioskGreeting }
    | { kind: 'error'; who: PersonId; text: string };

interface Copy {
    side: string;
    demo: string;
    off: string;
    fails: string;
    lockedTill: string;
    recorded: string;
    running: string;
    promptWhy: string;
    inWhy: string;
    outWhy: string;
    wrongWhy: string;
    lockedWhy: string;
    tooSoonWhy: string;
    justOutWhy: string;
    noPinWhy: string;
    tick: string;
    tickWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        side: 'Co ví server',
        demo: 'Zkuste i špatný PIN nebo dvakrát po sobě totéž jméno.',
        off: 'mimo práci',
        fails: 'chybné PINy: {n}/5',
        lockedTill: 'zamčeno do {time}',
        recorded: 'Zapsané směny',
        running: 'běží',
        promptWhy: 'Kiosk pozná směr sám: bez otevřené směny zapíše příchod, s otevřenou odchod.',
        inWhy: 'Zapsala se směna na místě {loc} od {time}, označená „{badge}“. Na kiosku se nikdo nepřihlašuje, klíčem je PIN. Skutečný kiosk se po {s} s sám vrátí na jména.',
        outWhy: 'Druhý PIN směnu uzavřel. „Odpracováno“ je celý zapsaný čas; povinné přestávky odečte až přehled hodin.',
        wrongWhy: 'Chybný pokus {n} z 5. Kiosk schválně neříká, kolik pokusů zbývá. Pět chyb během 15 minut zamkne toto jméno na tomto zařízení na 15 minut.',
        lockedWhy: 'Teď neprojde ani správný PIN. Posuňte čas na {time} a zkuste to znovu — správný PIN pak počítadlo vynuluje.',
        tooSoonWhy: 'Druhý PIN do 1 minuty po příchodu se bere jako omylem dvojí klepnutí, takže se nic nezapíše. Posuňte čas o 1 min.',
        justOutWhy: 'Stejně tak PIN do 1 minuty po odchodu: když se odpověď na odchod ztratí a člověk klepne znovu, nezačne mu nová směna.',
        noPinWhy: 'Každý si PIN nastaví sám v aplikaci ({path}). Do té doby kiosk u jména jen připomíná, ať si ho nastaví.',
        tick: 'Je {time}',
        tickWhy: 'Podle tohoto času běží zámek po chybných PINech i minutová pojistka proti dvojímu klepnutí.',
    },
    en: {
        side: 'What the server knows',
        demo: 'Try a wrong PIN too, or the same name twice in a row.',
        off: 'not at work',
        fails: 'wrong PINs: {n}/5',
        lockedTill: 'locked until {time}',
        recorded: 'Recorded shifts',
        running: 'running',
        promptWhy: 'The kiosk works out the direction itself: no open shift means clock-in, an open one means clock-out.',
        inWhy: 'A shift at {loc} from {time} is recorded, marked “{badge}”. Nobody signs in on the kiosk; the PIN is the key. The real kiosk goes back to the names by itself after {s} s.',
        outWhy: 'The second PIN closed the shift. “Worked” is the whole clocked time; mandatory breaks come off in the hours overview.',
        wrongWhy: 'Wrong try {n} of 5. The kiosk deliberately doesn’t say how many are left. Five wrong PINs within 15 minutes lock this name on this device for 15 minutes.',
        lockedWhy: 'Even the right PIN won’t work now. Move the clock to {time} and try again — a right PIN then resets the counter.',
        tooSoonWhy: 'A second PIN within 1 minute of clocking in counts as an accidental double tap, so nothing is recorded. Move the clock by 1 min.',
        justOutWhy: 'The same goes for a PIN within 1 minute of clocking out: if the answer to the clock-out got lost and they tap again, no new shift starts.',
        noPinWhy: 'Everyone sets their own PIN in the app ({path}). Until then the kiosk only reminds them by their name.',
        tick: 'It’s {time}',
        tickWhy: 'The lock after wrong PINs and the 1-minute double-tap guard both run on this clock.',
    },
    sk: {
        side: 'Čo vie server',
        demo: 'Skúste aj zlý PIN alebo dvakrát po sebe to isté meno.',
        off: 'mimo práce',
        fails: 'chybné PINy: {n}/5',
        lockedTill: 'zamknuté do {time}',
        recorded: 'Zapísané zmeny',
        running: 'beží',
        promptWhy: 'Kiosk smer pozná sám: bez otvorenej zmeny zapíše príchod, s otvorenou odchod.',
        inWhy: 'Zapísala sa zmena na mieste {loc} od {time}, označená „{badge}“. Na kiosku sa nikto neprihlasuje, kľúčom je PIN. Skutočný kiosk sa po {s} s sám vráti na mená.',
        outWhy: 'Druhý PIN zmenu uzavrel. „Odpracované“ je celý zapísaný čas; povinné prestávky odpočíta až prehľad hodín.',
        wrongWhy: 'Chybný pokus {n} z 5. Kiosk schválne nehovorí, koľko pokusov zostáva. Päť chýb počas 15 minút zamkne toto meno na tomto zariadení na 15 minút.',
        lockedWhy: 'Teraz neprejde ani správny PIN. Posuňte čas na {time} a skúste to znova — správny PIN potom počítadlo vynuluje.',
        tooSoonWhy: 'Druhý PIN do 1 minúty po príchode sa berie ako omylom dvojité ťuknutie, takže sa nič nezapíše. Posuňte čas o 1 min.',
        justOutWhy: 'Rovnako PIN do 1 minúty po odchode: keď sa odpoveď na odchod stratí a človek ťukne znova, nezačne mu nová zmena.',
        noPinWhy: 'Každý si PIN nastaví sám v aplikácii ({path}). Dovtedy kiosk pri mene len pripomína, aby si ho nastavil.',
        tick: 'Je {time}',
        tickWhy: 'Podľa tohto času beží zámok po chybných PINoch aj minútová poistka proti dvojitému ťuknutiu.',
    },
    uk: {
        side: 'Що знає сервер',
        demo: 'Спробуйте й неправильний PIN або те саме ім’я двічі поспіль.',
        off: 'не на роботі',
        fails: 'неправильні PIN: {n}/5',
        lockedTill: 'заблоковано до {time}',
        recorded: 'Записані зміни',
        running: 'триває',
        promptWhy: 'Кіоск сам визначає напрям: без відкритої зміни — прихід, з відкритою — відхід.',
        inWhy: 'Записано зміну в локації {loc} з {time} з позначкою «{badge}». На кіоску ніхто не входить в акаунт, ключ — це PIN. Справжній кіоск сам повертається до імен через {s} с.',
        outWhy: 'Другий PIN закрив зміну. «Відпрацьовано» — це весь записаний час; обов’язкові перерви віднімаються вже в огляді годин.',
        wrongWhy: 'Неправильна спроба {n} з 5. Кіоск навмисно не каже, скільки спроб лишилося. П’ять помилок за 15 хвилин блокують це ім’я на цьому пристрої на 15 хвилин.',
        lockedWhy: 'Зараз не пройде навіть правильний PIN. Переведіть годинник на {time} і спробуйте знову — правильний PIN тоді обнулить лічильник.',
        tooSoonWhy: 'Другий PIN протягом 1 хвилини після приходу вважається випадковим подвійним натисканням, тож нічого не записується. Переведіть годинник на 1 хв.',
        justOutWhy: 'Так само PIN протягом 1 хвилини після відходу: якщо відповідь на відхід загубилася й людина натиснула ще раз, нова зміна не почнеться.',
        noPinWhy: 'Кожен задає PIN сам у застосунку ({path}). Доти кіоск біля імені лише нагадує його задати.',
        tick: 'Зараз {time}',
        tickWhy: 'За цим часом рахуються і блокування після неправильних PIN, і хвилинний захист від подвійного натискання.',
    },
};

type Clocked =
    | { ok: true; action: 'in' | 'out'; at: number; startedAt: number; worked?: number }
    | { ok: false; error: 'wrong_pin' | 'locked' | 'too_soon' | 'just_out'; lockedUntil?: number; startedAt?: number; endedAt?: number; fails?: number };

/** Mirror of SQL kiosk_clock for one PIN entry (see the header). Pure: returns the answer and the new state. */
function clockAt(now: number, who: PersonId, pin: string, shifts: Shift[], attempts: Partial<Record<PersonId, Attempts>>) {
    const att = attempts[who];
    if (att?.lockedUntil && att.lockedUntil > now) {
        return { res: { ok: false, error: 'locked', lockedUntil: att.lockedUntil } as Clocked, shifts, attempts };
    }
    if (!(isValidPin(pin) && pin === DEMO_KIOSK_PIN)) {
        const fresh = !att || att.windowStart < now - LOCK_MIN * MIN;
        const fails = fresh ? 1 : att.fails + 1;
        const lockedUntil = fails >= MAX_FAILS ? now + LOCK_MIN * MIN : null;
        const next = { ...attempts, [who]: { fails, windowStart: fresh ? now : att.windowStart, lockedUntil } };
        const res: Clocked = lockedUntil ? { ok: false, error: 'locked', lockedUntil, fails } : { ok: false, error: 'wrong_pin', fails };
        return { res, shifts, attempts: next };
    }
    const cleared = { ...attempts };
    delete cleared[who];
    const open = shifts.find((s) => s.who === who && s.out === null);
    if (open && open.in > now - MIN) return { res: { ok: false, error: 'too_soon', startedAt: open.in } as Clocked, shifts, attempts: cleared };
    const lastOut = open ? null : shifts.filter((s) => s.who === who && s.out !== null && s.out > now - MIN).at(-1);
    if (lastOut) return { res: { ok: false, error: 'just_out', endedAt: lastOut.out! } as Clocked, shifts, attempts: cleared };
    if (open) {
        return {
            res: { ok: true, action: 'out', at: now, startedAt: open.in, worked: Math.floor((now - open.in) / MIN) } as Clocked,
            shifts: shifts.map((s) => (s.id === open.id ? { ...s, out: now } : s)),
            attempts: cleared,
        };
    }
    return {
        res: { ok: true, action: 'in', at: now, startedAt: now } as Clocked,
        shifts: [...shifts, { id: shifts.length + 1, who, in: now, out: null }],
        attempts: cleared,
    };
}

const TONE: Record<'in' | 'out' | 'warn' | 'error', string> = {
    in: 'bg-emerald-600 text-white',
    out: 'bg-indigo-600 text-white',
    warn: 'bg-amber-500 text-white',
    error: 'bg-red-600 text-white',
};

export default function KioskPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [now, setNow] = useState(DAY_START);
    const [view, setView] = useState<View>({ kind: 'grid' });
    const [pin, setPin] = useState('');
    // Tomáš has been at work since 06:58 (clocked in at this kiosk earlier).
    const [shifts, setShifts] = useState<Shift[]>([{ id: 1, who: 'tomas', in: at(2026, 12, 14, 6, 58), out: null }]);
    const [attempts, setAttempts] = useState<Partial<Record<PersonId, Attempts>>>({});
    const [result, setResult] = useState<{ tone: Tone; title: string; why: string } | null>(null);

    const openShift = (who: PersonId) => shifts.find((s) => s.who === who && s.out === null);
    const backToGrid = () => {
        setView({ kind: 'grid' });
        setPin('');
    };

    const tap = (who: PersonId) => {
        const p = person(who);
        setPin('');
        if (!p.hasPin) {
            setView({ kind: 'noPin', who });
            return setResult({ tone: 'warn', title: `${p.name}: ${t('kiosk.noPin')}`, why: fill(c.noPinWhy, { path: `${t('nav.settings')} → ${t('kioskPin.title')}` }) });
        }
        setView({ kind: 'pin', who });
        setResult({ tone: 'info', title: `${p.name} · ${t(openShift(who) ? 'kiosk.enterPinOut' : 'kiosk.enterPinIn')}`, why: c.promptWhy });
    };

    const press = (k: PinKey) => setPin((p) => pressPinKey(p, k));

    const submit = (who: PersonId) => {
        if (!isValidPin(pin)) return;
        const p = person(who);
        const out = clockAt(now, who, pin, shifts, attempts);
        setShifts(out.shifts);
        setAttempts(out.attempts);
        setPin('');
        const res = out.res;
        if (res.ok) {
            const greeting = kioskGreeting(
                { ok: true, action: res.action, name: p.first, at: iso(res.at), started_at: iso(res.startedAt), worked_minutes: res.worked ?? null },
                t,
                (s) => clock(Date.parse(s)),
            );
            setView({ kind: 'result', greeting });
            setResult({
                tone: 'ok',
                title: `${greeting.title} · ${greeting.detail}`,
                why: res.action === 'in' ? fill(c.inWhy, { loc: locName(LOC), time: clock(res.at), badge: t('kiosk.viaKioskBadge'), s: KIOSK_RESET_SECONDS }) : c.outWhy,
            });
            return;
        }
        const until = res.lockedUntil ? clock(res.lockedUntil) : null;
        const text = kioskErrorText(res.error, t, { until, started: res.startedAt ? clock(res.startedAt) : null, ended: res.endedAt ? clock(res.endedAt) : null });
        setView({ kind: 'error', who, text });
        const why =
            res.error === 'wrong_pin'
                ? fill(c.wrongWhy, { n: res.fails ?? 1 })
                : res.error === 'locked'
                  ? fill(c.lockedWhy, { time: until ?? '' })
                  : res.error === 'just_out'
                    ? c.justOutWhy
                    : c.tooSoonWhy;
        setResult({ tone: res.error === 'too_soon' || res.error === 'just_out' ? 'warn' : 'error', title: `${p.name}: ${text}`, why });
    };

    const advance = (minutes: number) => {
        const next = now + minutes * MIN;
        setNow(next);
        setResult({ tone: 'info', title: fill(c.tick, { time: clock(next) }), why: c.tickWhy });
    };

    // --- The kiosk screen ---
    let screen: ReactNode;
    if (view.kind === 'pin') {
        const p = person(view.who);
        screen = (
            <div className="space-y-2.5">
                <button
                    type="button"
                    onClick={backToGrid}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2 text-meta font-semibold text-ink-soft hover:bg-ink/5 dark:text-slate-300 dark:hover:bg-white/8 ${FOCUS}`}
                >
                    <ArrowLeftIcon weight="bold" aria-hidden="true" className="size-4" />
                    {t('kiosk.back')}
                </button>
                <div className="text-center">
                    <p className="text-card-title font-bold break-words text-ink dark:text-white">{p.name}</p>
                    <p className="text-meta text-ink-soft dark:text-slate-300">{t(openShift(view.who) ? 'kiosk.enterPinOut' : 'kiosk.enterPinIn')}</p>
                </div>
                <div className="mx-auto w-full max-w-60 space-y-2.5">
                    <div className="flex h-4 justify-center gap-2.5" role="status" aria-label={t('kiosk.pinDigits', { n: pin.length })}>
                        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
                            <span key={i} className={`size-3.5 rounded-full ${i < pin.length ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-ink/15 dark:bg-white/15'}`} />
                        ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                        {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as PinKey[]).map((d) => (
                            <button
                                key={d}
                                type="button"
                                onClick={() => press(d)}
                                className={`glass h-10 rounded-xl text-body font-semibold text-ink tabular-nums active:scale-95 disabled:opacity-40 dark:text-white ${FOCUS}`}
                            >
                                {d}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => press('clear')}
                            disabled={!pin}
                            className={`h-10 rounded-xl text-caption font-semibold text-ink-soft disabled:opacity-40 dark:text-slate-400 ${FOCUS}`}
                        >
                            {t('kiosk.clear')}
                        </button>
                        <button
                            type="button"
                            onClick={() => press('0')}
                            className={`glass h-10 rounded-xl text-body font-semibold text-ink tabular-nums active:scale-95 disabled:opacity-40 dark:text-white ${FOCUS}`}
                        >
                            0
                        </button>
                        <button
                            type="button"
                            onClick={() => press('back')}
                            disabled={!pin}
                            aria-label={t('kiosk.backspace')}
                            title={t('kiosk.backspace')}
                            className={`grid h-10 place-items-center rounded-xl text-ink-soft disabled:opacity-40 dark:text-slate-400 ${FOCUS}`}
                        >
                            <BackspaceIcon weight="bold" className="size-5" />
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() => submit(view.who)}
                        disabled={!isValidPin(pin)}
                        className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-body font-bold text-white disabled:opacity-40 ${FOCUS}`}
                    >
                        <CheckIcon weight="bold" aria-hidden="true" className="size-4.5" />
                        {t('kiosk.confirm')}
                    </button>
                    <p className="text-center text-caption text-ink-soft dark:text-slate-400">{t('kiosk.pinHint')}</p>
                </div>
            </div>
        );
    } else if (view.kind === 'grid') {
        screen = (
            <div className="space-y-2">
                <p className="text-meta font-semibold text-ink dark:text-white">{t('kiosk.tapName')}</p>
                <ul className="grid gap-1.5 @sm:grid-cols-2">
                    {PEOPLE.map((p) => {
                        const open = openShift(p.id);
                        return (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    onClick={() => tap(p.id)}
                                    className={`glass flex h-full min-h-14 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left active:scale-[0.98] ${FOCUS}`}
                                >
                                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-caption font-bold text-emerald-800 dark:text-emerald-200">
                                        {initials(p.name)}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-meta font-bold break-words text-ink dark:text-white">{p.name}</span>
                                        {open ? (
                                            <span className="flex items-center gap-1.5 text-caption font-semibold text-emerald-700 dark:text-emerald-400">
                                                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
                                                {t('kiosk.atWorkSince', { time: clock(open.in) })}
                                            </span>
                                        ) : !p.hasPin ? (
                                            <span className="block text-caption text-amber-700 dark:text-amber-400">{t('kiosk.noPin')}</span>
                                        ) : null}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        );
    } else {
        const tone = view.kind === 'result' ? view.greeting.tone : view.kind === 'noPin' ? 'warn' : 'error';
        const title = view.kind === 'result' ? view.greeting.title : person(view.who).name;
        const detail = view.kind === 'result' ? view.greeting.detail : view.kind === 'noPin' ? t('kiosk.noPinHelp') : view.text;
        const retry = view.kind === 'error' ? view.who : null;
        screen = (
            <div className={`rounded-2xl p-4 text-center shadow-lg ${TONE[tone]}`}>
                <p className="font-display text-card-title font-bold break-words">{title}</p>
                <p className="mt-1.5 text-meta font-medium text-pretty tabular-nums">{detail}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {retry && (
                        <button type="button" onClick={() => tap(retry)} className={`h-9 rounded-xl bg-white/20 px-3 text-meta font-bold ${FOCUS}`}>
                            {t('kiosk.tryAgain')}
                        </button>
                    )}
                    <button type="button" onClick={backToGrid} className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/20 px-3 text-meta font-bold ${FOCUS}`}>
                        <XIcon weight="bold" aria-hidden="true" className="size-4" />
                        {t(view.kind === 'result' ? 'kiosk.done' : 'kiosk.back')}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE KIOSK DEVICE at the entrance in Karlín */}
            <Panel title={t('kiosk.title')}>
                <div className="space-y-3 rounded-2xl bg-white/50 p-3 ring-1 ring-ink/10 dark:bg-slate-950/30 dark:ring-white/10">
                    <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-eyebrow text-ink-soft dark:text-slate-400">{ORG[language]}</p>
                            <p className="font-display text-card-title font-bold break-words text-ink dark:text-white">{locName(LOC)}</p>
                        </div>
                        <time dateTime={iso(now)} className="font-display text-2xl font-bold whitespace-nowrap text-ink tabular-nums dark:text-white">
                            {clock(now)}
                        </time>
                    </div>
                    {screen}
                </div>
            </Panel>

            {/* THE TEST: time, feedback, what the server holds */}
            <Panel title={c.side}>
                <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-caption text-pretty text-amber-900 dark:text-amber-200">
                    {t('kiosk.demoNote', { pin: DEMO_KIOSK_PIN })}. {c.demo}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ink/4 px-3 py-2 dark:bg-white/5">
                    <div className="min-w-0 flex-1 basis-40">
                        <p className="text-eyebrow text-ink-soft dark:text-slate-400">{SIM[language].title}</p>
                        <p className="text-meta font-semibold text-ink first-letter:uppercase dark:text-white">
                            {formatWeekdayDate(new Date(now))} · <span className="tabular-nums">{clock(now)}</span>
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {STEPS.map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => advance(s)}
                                aria-label={fill(SIM[language].advance, { step: stepLabel(s) })}
                                className={`h-9 rounded-xl bg-white/70 px-2.5 text-caption font-semibold text-ink tabular-nums ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10 ${FOCUS}`}
                            >
                                +{stepLabel(s)}
                            </button>
                        ))}
                    </div>
                </div>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

                <ul className="space-y-1">
                    {PEOPLE.map((p) => {
                        const open = openShift(p.id);
                        const att = attempts[p.id];
                        const locked = att?.lockedUntil && att.lockedUntil > now ? att.lockedUntil : null;
                        return (
                            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-2 text-caption">
                                <span className="font-semibold text-ink dark:text-white">{p.name}</span>
                                <span className="text-ink-soft dark:text-slate-400">
                                    {open ? t('kiosk.atWorkSince', { time: clock(open.in) }) : p.hasPin ? c.off : t('kiosk.noPin')}
                                    {att && !locked && att.fails > 0 && <span className="text-rose-600 dark:text-rose-400"> · {fill(c.fails, { n: att.fails })}</span>}
                                    {locked && <span className="font-semibold text-rose-600 dark:text-rose-400"> · {fill(c.lockedTill, { time: clock(locked) })}</span>}
                                </span>
                            </li>
                        );
                    })}
                </ul>

                <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <p className="text-meta font-semibold text-ink dark:text-white">{c.recorded}</p>
                    <ul className="space-y-1.5">
                        {shifts.map((s) => (
                            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <span className="min-w-0 text-caption">
                                    <span className="font-semibold text-ink dark:text-white">{person(s.who).name}</span>
                                    <span className="text-ink-soft tabular-nums dark:text-slate-400">
                                        {' '}
                                        · {locName(LOC)} · {clock(s.in)} – {s.out === null ? c.running : clock(s.out)}
                                    </span>
                                </span>
                                <span className="flex items-center gap-1.5 text-caption">
                                    {s.out !== null && <span className="font-semibold text-ink tabular-nums dark:text-white">{formatWorked(Math.floor((s.out - s.in) / MIN))}</span>}
                                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-800 dark:text-emerald-200">{t('kiosk.viaKioskBadge')}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            </Panel>
        </div>
    );
}
