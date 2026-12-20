import { useState } from 'react';
import { SignInIcon, SignOutIcon, WifiHighIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { venueNetworkOf, venueNetworkStatus } from '@features/locations/venueNetwork/ipMatch';
import { Action, Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: clock-in on the venue Wi-Fi (article venue-network) ---
 * The location's "Venue network" card (same labels as the app) next to a
 * tester: pick where the phone is, who it is, and clock in or out. The verdict
 * comes from the app's own rule (ipMatch.ts — the mirror of the database
 * check), so IPv6 /64 matching, exceptions and a changed provider address all
 * behave as they do for real. Sample addresses are documentation ranges.
 */

type PlaceId = 'cafe' | 'cafe6' | 'cafe6b' | 'line2' | 'mobile' | 'home' | 'newIp';
const PLACES: { id: PlaceId; ip: string }[] = [
    { id: 'cafe', ip: '203.0.113.7' },
    { id: 'cafe6', ip: '2001:db8:1:2::1a' },
    { id: 'cafe6b', ip: '2001:db8:1:2:9f3:51ff:fe0c:77' },
    { id: 'line2', ip: '198.51.100.20' },
    { id: 'mobile', ip: '192.0.2.150' },
    { id: 'home', ip: '192.0.2.44' },
    { id: 'newIp', ip: '203.0.113.99' },
];
type PersonId = 'eva' | 'tomas' | 'klara';
const PEOPLE: { id: PersonId; name: string }[] = [
    { id: 'eva', name: 'Eva Dvořáková' },
    { id: 'tomas', name: 'Tomáš Král' },
    { id: 'klara', name: 'Klára Horáková' },
];
const MAX = 3;

interface Copy {
    where: string;
    places: Record<PlaceId, string>;
    who: string;
    clockIn: string;
    clockOut: string;
    exemptionsHint: string;
    already: string;
    tester: string;
    address: string;
    in: { off: string; offWhy: string; offNewIp: string; on: string; onWhy: string; onWhy6: string; exempt: string; exemptWhy: string; unchecked: string; uncheckedWhy: string };
    out: { ok: string; marked: string; markedWhy: string };
}

const COPY: Record<Language, Copy> = {
    cs: {
        where: 'Kde je teď telefon?',
        places: {
            cafe: 'Wi-Fi kavárny',
            cafe6: 'Wi-Fi kavárny přes IPv6',
            cafe6b: 'Wi-Fi kavárny, jiný telefon (IPv6)',
            line2: 'Záložní linka kavárny (LTE)',
            mobile: 'Mobilní data',
            home: 'Wi-Fi doma',
            newIp: 'Wi-Fi kavárny po změně adresy u poskytovatele',
        },
        who: 'Kdo zapisuje?',
        clockIn: 'Příchod',
        clockOut: 'Odchod',
        exemptionsHint: 'Klepnutím přidáte nebo odeberete výjimku.',
        already: 'Tahle síť už je uložená.',
        tester: 'Vyzkoušejte příchod a odchod',
        address: 'Adresa sítě',
        in: {
            off: 'Příchod odmítnut',
            offWhy: 'Telefon není na žádné uložené síti a {name} nemá výjimku.',
            offNewIp: 'Stejná Wi-Fi, ale poskytovatel změnil adresu, takže už nesedí s uloženou sítí. Uložte síť znovu (na Wi-Fi kavárny klepněte na tlačítko výše).',
            on: 'Příchod zapsán',
            onWhy: 'Adresa {ip} patří k uložené síti.',
            onWhy6: 'U IPv6 se porovnává celá síť ({net}), ne jedno zařízení, takže projde každý telefon na téže Wi-Fi.',
            exempt: 'Příchod zapsán s poznámkou',
            exemptWhy: '{name} je ve výjimkách, takže příchod projde i mimo síť podniku. V docházce u něj vedoucí uvidí poznámku.',
            unchecked: 'Příchod zapsán',
            uncheckedWhy: 'Kontrola je vypnutá, takže příchod projde odkudkoli.',
        },
        out: {
            ok: 'Odchod zapsán',
            marked: 'Odchod zapsán s poznámkou',
            markedWhy: 'Odchod projde i mimo síť, aby šla zapomenutá směna vždy ukončit. Vedoucí uvidí poznámku.',
        },
    },
    en: {
        where: 'Where is the phone now?',
        places: {
            cafe: 'Café Wi-Fi',
            cafe6: 'Café Wi-Fi over IPv6',
            cafe6b: 'Café Wi-Fi, another phone (IPv6)',
            line2: 'Café backup line (LTE)',
            mobile: 'Mobile data',
            home: 'Home Wi-Fi',
            newIp: 'Café Wi-Fi after the provider changed the address',
        },
        who: 'Who is clocking?',
        clockIn: 'Clock in',
        clockOut: 'Clock out',
        exemptionsHint: 'Tap to add or remove an exception.',
        already: 'This network is already saved.',
        tester: 'Try clocking in and out',
        address: 'Network address',
        in: {
            off: 'Clock-in refused',
            offWhy: 'The phone is on none of the saved networks and {name} has no exception.',
            offNewIp: 'Same Wi-Fi, but the provider changed its address, so it no longer matches the saved network. Save the network again (on the café Wi-Fi, tap the button above).',
            on: 'Clocked in',
            onWhy: 'The address {ip} belongs to a saved network.',
            onWhy6: 'With IPv6 the whole network ({net}) is compared, not one device, so every phone on the same Wi-Fi gets through.',
            exempt: 'Clocked in, with a note',
            exemptWhy: '{name} is on the exceptions list, so the clock-in goes through off the venue network. The manager sees a note in the timesheet.',
            unchecked: 'Clocked in',
            uncheckedWhy: 'The check is off, so clock-in works from anywhere.',
        },
        out: {
            ok: 'Clocked out',
            marked: 'Clocked out, with a note',
            markedWhy: 'Clock-out works off the network too, so a forgotten shift can always be closed. The manager sees a note.',
        },
    },
    sk: {
        where: 'Kde je teraz telefón?',
        places: {
            cafe: 'Wi-Fi kaviarne',
            cafe6: 'Wi-Fi kaviarne cez IPv6',
            cafe6b: 'Wi-Fi kaviarne, iný telefón (IPv6)',
            line2: 'Záložná linka kaviarne (LTE)',
            mobile: 'Mobilné dáta',
            home: 'Wi-Fi doma',
            newIp: 'Wi-Fi kaviarne po zmene adresy u poskytovateľa',
        },
        who: 'Kto zapisuje?',
        clockIn: 'Príchod',
        clockOut: 'Odchod',
        exemptionsHint: 'Ťuknutím pridáte alebo odoberiete výnimku.',
        already: 'Táto sieť je už uložená.',
        tester: 'Vyskúšajte príchod a odchod',
        address: 'Adresa siete',
        in: {
            off: 'Príchod odmietnutý',
            offWhy: 'Telefón nie je na žiadnej uloženej sieti a {name} nemá výnimku.',
            offNewIp: 'Rovnaká Wi-Fi, ale poskytovateľ zmenil adresu, takže už nesedí s uloženou sieťou. Uložte sieť znova (na Wi-Fi kaviarne ťuknite na tlačidlo vyššie).',
            on: 'Príchod zapísaný',
            onWhy: 'Adresa {ip} patrí k uloženej sieti.',
            onWhy6: 'Pri IPv6 sa porovnáva celá sieť ({net}), nie jedno zariadenie, takže prejde každý telefón na tej istej Wi-Fi.',
            exempt: 'Príchod zapísaný s poznámkou',
            exemptWhy: '{name} je vo výnimkách, takže príchod prejde aj mimo siete podniku. V dochádzke uvidí vedúci poznámku.',
            unchecked: 'Príchod zapísaný',
            uncheckedWhy: 'Kontrola je vypnutá, takže príchod prejde odkiaľkoľvek.',
        },
        out: {
            ok: 'Odchod zapísaný',
            marked: 'Odchod zapísaný s poznámkou',
            markedWhy: 'Odchod prejde aj mimo siete, aby sa zabudnutá zmena dala vždy ukončiť. Vedúci uvidí poznámku.',
        },
    },
    uk: {
        where: 'Де зараз телефон?',
        places: {
            cafe: 'Wi-Fi кав’ярні',
            cafe6: 'Wi-Fi кав’ярні через IPv6',
            cafe6b: 'Wi-Fi кав’ярні, інший телефон (IPv6)',
            line2: 'Резервна лінія кав’ярні (LTE)',
            mobile: 'Мобільний інтернет',
            home: 'Домашній Wi-Fi',
            newIp: 'Wi-Fi кав’ярні після зміни адреси в провайдера',
        },
        who: 'Хто відмічається?',
        clockIn: 'Прихід',
        clockOut: 'Відхід',
        exemptionsHint: 'Натисніть, щоб додати або прибрати виняток.',
        already: 'Цю мережу вже збережено.',
        tester: 'Спробуйте прихід і відхід',
        address: 'Адреса мережі',
        in: {
            off: 'Прихід відхилено',
            offWhy: 'Телефон не в жодній збереженій мережі, а {name} не має винятку.',
            offNewIp: 'Той самий Wi-Fi, але провайдер змінив адресу, тож вона вже не збігається зі збереженою мережею. Збережіть мережу ще раз (у Wi-Fi кав’ярні натисніть кнопку вище).',
            on: 'Прихід записано',
            onWhy: 'Адреса {ip} належить до збереженої мережі.',
            onWhy6: 'Для IPv6 порівнюється вся мережа ({net}), а не один пристрій, тож пройде кожен телефон у тому самому Wi-Fi.',
            exempt: 'Прихід записано з позначкою',
            exemptWhy: '{name} є у винятках, тож прихід пройде й поза мережею закладу. У табелі керівник побачить позначку.',
            unchecked: 'Прихід записано',
            uncheckedWhy: 'Перевірку вимкнено, тож прихід пройде звідусіль.',
        },
        out: {
            ok: 'Відхід записано',
            marked: 'Відхід записано з позначкою',
            markedWhy: 'Відхід проходить і поза мережею, щоб забуту зміну завжди можна було закрити. Керівник побачить позначку.',
        },
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

interface Saved {
    id: number;
    label: string;
    network: string;
}

export default function VenueNetworkPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [place, setPlace] = useState<PlaceId>('cafe');
    const [person, setPerson] = useState<PersonId>('eva');
    const [label, setLabel] = useState('');
    const [saved, setSaved] = useState<Saved[]>([]);
    const [checkOn, setCheckOn] = useState(false);
    const [exempt, setExempt] = useState<PersonId[]>([]);
    const [notice, setNotice] = useState<string | null>(null);
    const [result, setResult] = useState<{ tone: Tone; title: string; why: string; tag?: string } | null>(null);

    const ip = PLACES.find((p) => p.id === place)!.ip;
    const name = PEOPLE.find((p) => p.id === person)!.name;
    const networks = saved.map((s) => s.network);
    const on = checkOn && saved.length > 0;

    const save = () => {
        const network = venueNetworkOf(ip)!;
        if (networks.includes(network)) return setNotice(c.already);
        if (saved.length >= MAX) return setNotice(t('venueNet.err.limit'));
        setSaved((list) => [...list, { id: Date.now(), label: label.trim(), network }]);
        setLabel('');
        setNotice(t('venueNet.added'));
    };
    const remove = (id: number) => {
        const next = saved.filter((s) => s.id !== id);
        setSaved(next);
        if (next.length === 0) setCheckOn(false); // the server switches the check off with the last network
        setNotice(null);
    };

    const clock = (direction: 'in' | 'out') => {
        const status = venueNetworkStatus({ checkOn: on, networks, ip, exempt: exempt.includes(person) });
        if (direction === 'out') {
            const marked = status === 'off' || status === 'exempt';
            return setResult(marked ? { tone: 'warn', title: c.out.marked, why: c.out.markedWhy, tag: t('venueNet.offSiteOut') } : { tone: 'ok', title: c.out.ok, why: '' });
        }
        if (status === null) return setResult({ tone: 'ok', title: c.in.unchecked, why: saved.length ? c.in.uncheckedWhy : `${c.in.uncheckedWhy} ${t('venueNet.checkNeedsNetwork')}` });
        if (status === 'on') {
            const net = venueNetworkOf(ip)!;
            return setResult({ tone: 'ok', title: c.in.on, why: net.includes(':') ? fill(c.in.onWhy6, { net }) : fill(c.in.onWhy, { ip }) });
        }
        if (status === 'exempt') return setResult({ tone: 'warn', title: c.in.exempt, why: fill(c.in.exemptWhy, { name }), tag: t('venueNet.offSiteIn') });
        const providerChanged = place === 'newIp' && networks.includes(venueNetworkOf(PLACES[0].ip)!);
        return setResult({ tone: 'error', title: `${c.in.off}: ${t('venueNet.err.required')}`, why: providerChanged ? c.in.offNewIp : fill(c.in.offWhy, { name }) });
    };

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP'S CARD: Team → location → Venue network */}
            <Panel title={`${t('venueNet.title')} · Karlín`}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('venueNet.hint')}</p>
                {saved.length > 0 && (
                    <ul className="space-y-1.5">
                        {saved.map((n, i) => (
                            <li key={n.id} className="flex items-center gap-2 rounded-lg bg-white/70 py-1.5 pr-1 pl-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <WifiHighIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <div className="min-w-0 flex-1">
                                    <p className="text-meta font-semibold break-words text-ink dark:text-white">{n.label || t('venueNet.unnamed', { n: i + 1 })}</p>
                                    <p className="text-caption break-all text-ink-soft tabular-nums dark:text-slate-400">{n.network}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => remove(n.id)}
                                    aria-label={t('venueNet.remove')}
                                    title={t('venueNet.remove')}
                                    className={`grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 ${FOCUS}`}
                                >
                                    <XIcon weight="bold" className="size-4" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="flex flex-col gap-2 @md:flex-row">
                    <input
                        value={label}
                        onChange={(e) => setLabel(e.target.value.slice(0, 40))}
                        placeholder={t('venueNet.labelPlaceholder')}
                        aria-label={t('venueNet.labelPlaceholder')}
                        className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                    />
                    <Action quiet icon={WifiHighIcon} onClick={save}>
                        {t('venueNet.useCurrent')}
                    </Action>
                </div>
                {notice && <p className="text-caption text-ink-soft dark:text-slate-400">{notice}</p>}
                <Switch label={t('venueNet.check')} hint={saved.length ? t('venueNet.checkHint') : t('venueNet.checkNeedsNetwork')} on={on} disabled={!saved.length} onChange={setCheckOn} />
                {on && (
                    <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-caption text-pretty text-amber-800 dark:text-amber-200">
                        <WarningIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                        {t('venueNet.ispWarning')}
                    </p>
                )}
                <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <p className="text-meta font-semibold text-ink dark:text-white">{t('venueNet.exemptions')}</p>
                    <p className="text-caption text-ink-soft dark:text-slate-400">{c.exemptionsHint}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {PEOPLE.map((p) => {
                            const isOn = exempt.includes(p.id);
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    aria-pressed={isOn}
                                    onClick={() => setExempt((list) => (isOn ? list.filter((x) => x !== p.id) : [...list, p.id]))}
                                    className={`rounded-full px-2.5 py-1 text-caption font-semibold transition-colors ${FOCUS} ${
                                        isOn ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/40 dark:text-emerald-200' : 'bg-ink/4 text-ink-soft hover:bg-ink/8 dark:bg-white/6 dark:text-slate-300'
                                    }`}
                                >
                                    {p.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </Panel>

            {/* THE TEST: where, who, clock in / out */}
            <Panel title={c.tester}>
                <Choice label={c.where} value={place} onChange={setPlace} options={PLACES.map((p) => ({ value: p.id, label: c.places[p.id] }))} />
                <p className="text-caption text-ink-soft dark:text-slate-400">
                    {c.address}: <span className="font-mono break-all text-ink dark:text-white">{ip}</span>
                </p>
                <Choice label={c.who} value={person} onChange={setPerson} options={PEOPLE.map((p) => ({ value: p.id, label: p.name }))} />
                <div className="flex flex-wrap gap-2">
                    <Action icon={SignInIcon} onClick={() => clock('in')}>
                        {c.clockIn}
                    </Action>
                    <Action quiet icon={SignOutIcon} onClick={() => clock('out')}>
                        {c.clockOut}
                    </Action>
                </div>
                {result && (
                    <Outcome tone={result.tone} title={result.title} why={result.why || undefined}>
                        {result.tag && (
                            <span className="inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-caption font-semibold text-amber-800 dark:text-amber-200">{result.tag}</span>
                        )}
                    </Outcome>
                )}
            </Panel>
        </div>
    );
}
