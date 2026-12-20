import { useState, type ReactNode } from 'react';
import { CalendarPlusIcon, HandGrabbingIcon, LightningIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buildShiftDates } from '@features/timesheets/shiftTimes';
import { restIssues } from '@features/schedule/restRules';
import { Action, Choice, Outcome, Panel, type Tone } from './kit';
import { LOCATION, NAMES, NOW, Pill, RowButton, ShiftLine, at, fill, isAfterNow, overlaps, timeRange, type PersonId } from './scheduleKit';

/**
 * --- PLAYGROUND: open shifts (article open-shifts) ---
 * Jakub (planner) posts a shift nobody has; Eva, Tomáš and Klára claim it.
 * Rules as the app has them:
 *   • claiming is first come, first served, no approval: the update only
 *     succeeds while claimed_by is still empty (openShiftService.claim), the
 *     slower person gets "Too late"; members see unclaimed posts + their own;
 *   • planners don't claim; they "Add to rota", which creates the real shift for
 *     the claimer and retires the post — refused when the claimer already works
 *     then (the rota's no-overlap constraint → schedule.overlap);
 *   • posting notifies members who aren't already on a shift at that time
 *     (mirror of _open_shift_notify in 20261219130000_open_shift_notifications.sql;
 *     no location roster in this sample, so every member counts).
 * End ≤ start means overnight, as buildShiftDates (the app's form helper) does.
 */

type Member = 'eva' | 'tomas' | 'klara';
type Role = 'jakub' | Member;
const MEMBERS: Member[] = ['eva', 'tomas', 'klara'];
const ROLES: Role[] = ['jakub', ...MEMBERS];

interface RotaShift {
    id: string;
    user_id: PersonId;
    starts_at: string;
    ends_at: string;
}
interface Post {
    id: number;
    starts_at: string;
    ends_at: string;
    role: string | null;
    claimedBy: Member | null;
}

const ROTA: RotaShift[] = [
    { id: 'r1', user_id: 'tomas', starts_at: at('2026-12-21', '14:00'), ends_at: at('2026-12-21', '23:00') },
    { id: 'r2', user_id: 'eva', starts_at: at('2026-12-22', '07:00'), ends_at: at('2026-12-22', '15:00') },
    { id: 'r3', user_id: 'klara', starts_at: at('2026-12-22', '09:00'), ends_at: at('2026-12-22', '17:00') },
];

interface Copy {
    youAre: string;
    roles: Record<Role, string>;
    plannerNote: string;
    rota: string;
    roleExample: string;
    postedWhy: string;
    notified: string;
    notNotified: string;
    nobody: string;
    claimedWhy: string;
    claimedOverlap: string;
    releasedTitle: string;
    releasedWhy: string;
    race: string;
    tooLateWhy: string;
    addedWhy: string;
    overlapWhy: string;
    removedTitle: string;
    removedWhy: string;
    pastTitle: string;
    pastWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        youAre: 'Kdo jste?',
        roles: { jakub: 'plánuje rozpis', eva: 'členka týmu', tomas: 'člen týmu', klara: 'členka týmu' },
        plannerNote: 'Plánující směny vypisuje a přidává do plánu; brát je můžou členové týmu.',
        rota: 'Rozpis',
        roleExample: 'např. Barista',
        postedWhy: 'Kdo z členů týmu má v tu dobu volno, dostane upozornění. Kdo první klepne na {claim}, ten ji má.',
        notified: 'Upozornění dostali: {names}.',
        notNotified: 'Bez upozornění (v tu dobu už pracují): {names}.',
        nobody: 'Nikdo nedostal upozornění — všichni v tu dobu pracují.',
        claimedWhy: 'Kdo dřív přijde, ten bere — nic se neschvaluje. Ostatní ji už nevidí a {planner} dostane upozornění. Do rozpisu ji teď přidá plánující tlačítkem {toRota}.',
        claimedOverlap: 'Pozor: v tu dobu už máte směnu ({time}). Vzít ji jde, ale do plánu ji plánující nepřidá, dokud se to nevyřeší.',
        releasedTitle: 'Směna vrácena',
        releasedWhy: 'Je znovu volná a může ji vzít kdokoli z týmu.',
        race: '{name} klepne ve stejnou chvíli',
        tooLateWhy: 'Směnu dostane jen ten, kdo ji vzal první — tentokrát {name}. Vám prostě zmizela ze seznamu.',
        addedWhy: '{name} má směnu v rozpisu a vypsaná nabídka zmizela.',
        overlapWhy: 'Rozpis nikdy nedovolí, aby jeden člověk měl dvě překrývající se směny ({name} už pracuje {time}). Nabídku odeberte, nebo nejdřív přesuňte tu druhou směnu.',
        removedTitle: 'Volná směna odebrána',
        removedWhy: 'Zmizela všem; kdo ji vzal, o ni přišel.',
        pastTitle: 'Tenhle čas už minul',
        pastWhy: 'Vypsat jde jen směnu, která teprve začne. Zvolte pozdější datum.',
    },
    en: {
        youAre: 'Who are you?',
        roles: { jakub: 'plans the rota', eva: 'team member', tomas: 'team member', klara: 'team member' },
        plannerNote: 'Planners post shifts and add them to the rota; team members claim them.',
        rota: 'Rota',
        roleExample: 'e.g. Barista',
        postedWhy: 'Team members who are free at that time get a notification. Whoever taps {claim} first gets it.',
        notified: 'Notified: {names}.',
        notNotified: 'Not notified (already working then): {names}.',
        nobody: 'Nobody was notified — everyone works at that time.',
        claimedWhy: 'First come, first served — nothing to approve. Others no longer see it and {planner} gets a notification. The planner now puts it in the rota with {toRota}.',
        claimedOverlap: 'Heads-up: you already have a shift then ({time}). Claiming works, but the planner can’t add it to the rota until that’s sorted.',
        releasedTitle: 'Shift given back',
        releasedWhy: 'It’s open again and anyone on the team can claim it.',
        race: '{name} taps at the same moment',
        tooLateWhy: 'Only whoever claims it first gets it — this time {name}. For you it simply disappeared from the list.',
        addedWhy: '{name} now has the shift in the rota and the open post is gone.',
        overlapWhy: 'The rota never lets one person have two overlapping shifts ({name} already works {time}). Remove the post, or move that other shift first.',
        removedTitle: 'Open shift removed',
        removedWhy: 'It disappeared for everyone; whoever had claimed it lost it.',
        pastTitle: 'That time has already passed',
        pastWhy: 'You can only post a shift that hasn’t started yet. Pick a later date.',
    },
    sk: {
        youAre: 'Kto ste?',
        roles: { jakub: 'plánuje rozpis', eva: 'členka tímu', tomas: 'člen tímu', klara: 'členka tímu' },
        plannerNote: 'Plánujúci zmeny vypisuje a pridáva do plánu; brať ich môžu členovia tímu.',
        rota: 'Rozpis',
        roleExample: 'napr. Barista',
        postedWhy: 'Kto z členov tímu má v tom čase voľno, dostane upozornenie. Kto prvý ťukne na {claim}, ten ju má.',
        notified: 'Upozornenie dostali: {names}.',
        notNotified: 'Bez upozornenia (v tom čase už pracujú): {names}.',
        nobody: 'Nikto nedostal upozornenie — všetci v tom čase pracujú.',
        claimedWhy: 'Kto prv príde, ten berie — nič sa neschvaľuje. Ostatní ju už nevidia a {planner} dostane upozornenie. Do rozpisu ju teraz pridá plánujúci tlačidlom {toRota}.',
        claimedOverlap: 'Pozor: v tom čase už máte zmenu ({time}). Zobrať ju možno, ale do plánu ju plánujúci nepridá, kým sa to nevyrieši.',
        releasedTitle: 'Zmena vrátená',
        releasedWhy: 'Je znova voľná a môže ju zobrať ktokoľvek z tímu.',
        race: '{name} ťukne v tej istej chvíli',
        tooLateWhy: 'Zmenu dostane len ten, kto ju zobral prvý — tentoraz {name}. Vám jednoducho zmizla zo zoznamu.',
        addedWhy: '{name} má zmenu v rozpise a vypísaná ponuka zmizla.',
        overlapWhy: 'Rozpis nikdy nedovolí, aby jeden človek mal dve prekrývajúce sa zmeny ({name} už pracuje {time}). Ponuku odoberte, alebo najprv presuňte tú druhú zmenu.',
        removedTitle: 'Voľná zmena odobratá',
        removedWhy: 'Zmizla všetkým; kto ju zobral, o ňu prišiel.',
        pastTitle: 'Tento čas už uplynul',
        pastWhy: 'Vypísať sa dá len zmena, ktorá ešte len začne. Zvoľte neskorší dátum.',
    },
    uk: {
        youAre: 'Хто ви?',
        roles: { jakub: 'планує графік', eva: 'член команди', tomas: 'член команди', klara: 'член команди' },
        plannerNote: 'Плановик створює вільні зміни й додає їх у графік; брати їх можуть члени команди.',
        rota: 'Графік',
        roleExample: 'напр. Бариста',
        postedWhy: 'Члени команди, вільні в цей час, отримують сповіщення. Хто першим натисне {claim}, того й зміна.',
        notified: 'Сповіщення отримали: {names}.',
        notNotified: 'Без сповіщення (у цей час уже працюють): {names}.',
        nobody: 'Ніхто не отримав сповіщення — у цей час працюють усі.',
        claimedWhy: 'Хто перший, того й зміна — нічого не схвалюється. Інші її більше не бачать, а {planner} отримує сповіщення. Тепер плановик додасть її в графік кнопкою {toRota}.',
        claimedOverlap: 'Увага: у цей час у вас уже є зміна ({time}). Взяти можна, але плановик не додасть її в графік, доки це не розв’язано.',
        releasedTitle: 'Зміну повернено',
        releasedWhy: 'Вона знову вільна, і її може взяти будь-хто з команди.',
        race: '{name} натискає тієї ж миті',
        tooLateWhy: 'Зміну отримує лише той, хто взяв її першим, — цього разу {name}. У вас вона просто зникла зі списку.',
        addedWhy: '{name} тепер має цю зміну в графіку, а оголошення про вільну зміну зникло.',
        overlapWhy: 'Графік ніколи не дозволяє одній людині мати дві зміни, що перетинаються ({name} уже працює {time}). Видаліть оголошення або спершу перенесіть іншу зміну.',
        removedTitle: 'Вільну зміну видалено',
        removedWhy: 'Вона зникла для всіх; хто її взяв, утратив її.',
        pastTitle: 'Цей час уже минув',
        pastWhy: 'Опублікувати можна лише зміну, яка ще не почалася. Виберіть пізнішу дату.',
    },
};

interface Result {
    tone: Tone;
    title: string;
    why: string;
}

const INPUT =
    'h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:[color-scheme:dark]';

export default function OpenShiftsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [role, setRole] = useState<Role>('jakub');
    const [rota, setRota] = useState<RotaShift[]>(ROTA);
    const [posts, setPosts] = useState<Post[]>([{ id: 1, starts_at: at('2026-12-23', '16:00'), ends_at: at('2026-12-23', '22:00'), role: 'Barista', claimedBy: null }]);
    const [nextId, setNextId] = useState(2);
    const [form, setForm] = useState<{ date: string; start: string; end: string; role: string } | null>(null);
    const [result, setResult] = useState<Result | null>(null);

    const canManage = role === 'jakub';
    const clashFor = (p: PersonId, s: { starts_at: string; ends_at: string }) => rota.find((r) => r.user_id === p && overlaps(r, s));
    const live = posts.filter((p) => Date.parse(p.ends_at) > Date.parse(NOW));
    const relevant = canManage ? live : live.filter((p) => !p.claimedBy || p.claimedBy === role);
    const unclaimed = relevant.filter((p) => !p.claimedBy).length;

    const pickRole = (r: Role) => {
        setRole(r);
        setForm(null);
        setResult(null);
    };

    // --- planner ---
    const post = () => {
        if (!form) return;
        const { startDate, endDate } = buildShiftDates(form.date, form.start, form.end);
        const local = (d: Date) => at(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
        const item: Post = { id: nextId, starts_at: local(startDate), ends_at: local(endDate), role: form.role.trim() || null, claimedBy: null };
        if (!isAfterNow(item.starts_at)) return setResult({ tone: 'error', title: c.pastTitle, why: c.pastWhy });
        setNextId(nextId + 1);
        setPosts((list) => [...list, item].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
        setForm(null);
        // Who hears about it: members not already on a shift then (the poster is a planner).
        const told = MEMBERS.filter((m) => !clashFor(m, item)).map((m) => NAMES[m]);
        const busy = MEMBERS.filter((m) => clashFor(m, item)).map((m) => NAMES[m]);
        const who = told.length ? [fill(c.notified, { names: told.join(', ') }), busy.length ? fill(c.notNotified, { names: busy.join(', ') }) : ''].filter(Boolean).join(' ') : c.nobody;
        setResult({ tone: 'ok', title: t('open.posted'), why: `${fill(c.postedWhy, { claim: t('open.claim') })} ${who}` });
    };
    const addToRota = (p: Post) => {
        const who = p.claimedBy!;
        const clash = clashFor(who, p);
        if (clash) return setResult({ tone: 'error', title: t('schedule.overlap'), why: fill(c.overlapWhy, { name: NAMES[who], time: timeRange(clash) }) });
        setRota((list) => [...list, { id: `o${p.id}`, user_id: who, starts_at: p.starts_at, ends_at: p.ends_at }]);
        setPosts((list) => list.filter((x) => x.id !== p.id));
        setResult({ tone: 'ok', title: t('open.addedToRota'), why: fill(c.addedWhy, { name: NAMES[who] }) });
    };
    const remove = (p: Post) => {
        setPosts((list) => list.filter((x) => x.id !== p.id));
        setResult({ tone: 'info', title: c.removedTitle, why: c.removedWhy });
    };

    // --- members ---
    const claim = (p: Post, me: Member) => {
        setPosts((list) => list.map((x) => (x.id === p.id && !x.claimedBy ? { ...x, claimedBy: me } : x)));
        const clash = clashFor(me, p);
        const why = fill(c.claimedWhy, { toRota: t('open.toRota'), planner: NAMES.jakub });
        setResult(clash ? { tone: 'warn', title: t('open.claimed'), why: `${why} ${fill(c.claimedOverlap, { time: timeRange(clash) })}` } : { tone: 'ok', title: t('open.claimed'), why });
    };
    const race = (p: Post, other: Member) => {
        setPosts((list) => list.map((x) => (x.id === p.id && !x.claimedBy ? { ...x, claimedBy: other } : x)));
        setResult({ tone: 'error', title: t('open.tooLate'), why: fill(c.tooLateWhy, { name: NAMES[other] }) });
    };
    const release = (p: Post) => {
        setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, claimedBy: null } : x)));
        setResult({ tone: 'info', title: c.releasedTitle, why: c.releasedWhy });
    };

    const flags = restIssues(rota.map((r) => ({ ...r, all_day: false })));
    const firstFree = relevant.find((p) => !p.claimedBy);
    const rival = MEMBERS.find((m) => m !== role) ?? 'tomas';

    const field = (label: string, input: ReactNode) => (
        <label className="block min-w-0 space-y-1">
            <span className="text-caption font-semibold text-ink-soft dark:text-slate-400">{label}</span>
            {input}
        </label>
    );

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                <Choice
                    label={c.youAre}
                    value={role}
                    onChange={pickRole}
                    options={ROLES.map((r) => ({
                        value: r,
                        label: (
                            <>
                                {NAMES[r]} <span className="font-medium opacity-75">· {c.roles[r]}</span>
                            </>
                        ),
                    }))}
                />

                {/* THE APP'S CARD: Schedule → Open shifts */}
                <Panel
                    title={
                        <span className="flex items-center gap-1.5">
                            {t('open.title')}
                            {unclaimed > 0 && <span className="rounded-full bg-emerald-500/12 px-1.5 leading-4 text-emerald-700 tabular-nums dark:text-emerald-300">{unclaimed}</span>}
                        </span>
                    }
                >
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{canManage ? c.plannerNote : t('open.hint')}</p>
                    {canManage && !form && (
                        <Action quiet icon={PlusIcon} onClick={() => setForm({ date: '2026-12-22', start: '12:00', end: '20:00', role: '' })}>
                            {t('open.post')}
                        </Action>
                    )}
                    {canManage && form && (
                        <div className="space-y-2 rounded-xl bg-white/60 p-2.5 ring-1 ring-emerald-500/25 dark:bg-white/5">
                            <p className="text-meta font-semibold text-ink dark:text-white">
                                {t('open.post')} · {LOCATION}
                            </p>
                            <div className="grid gap-2 @md:grid-cols-3">
                                {field(
                                    t('overview.colDate'),
                                    <input type="date" min="2026-12-20" max="2027-01-31" value={form.date} onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })} className={INPUT} />,
                                )}
                                <div className="grid grid-cols-2 gap-2 @md:col-span-2">
                                    {field(t('shiftEditor.startTime'), <input type="time" value={form.start} onChange={(e) => e.target.value && setForm({ ...form, start: e.target.value })} className={INPUT} />)}
                                    {field(t('shiftEditor.endTime'), <input type="time" value={form.end} onChange={(e) => e.target.value && setForm({ ...form, end: e.target.value })} className={INPUT} />)}
                                </div>
                            </div>
                            {form.end <= form.start && <p className="text-caption text-amber-700 dark:text-amber-300">{t('shiftEditor.overnight')}</p>}
                            {field(
                                t('open.roleOptional'),
                                <input value={form.role} maxLength={40} placeholder={c.roleExample} onChange={(e) => setForm({ ...form, role: e.target.value })} className={`${INPUT} placeholder:text-ink-soft/70`} />,
                            )}
                            <div className="flex flex-wrap gap-2">
                                <Action icon={PlusIcon} onClick={post}>
                                    {t('open.post')}
                                </Action>
                                <Action quiet onClick={() => setForm(null)}>
                                    {t('common.cancel')}
                                </Action>
                            </div>
                        </div>
                    )}

                    {relevant.length === 0 ? (
                        <p className="text-meta text-ink-soft dark:text-slate-400">{t('open.empty')}</p>
                    ) : (
                        <ul className="space-y-1">
                            {relevant.map((p) => {
                                const mine = p.claimedBy === role;
                                return (
                                    <ShiftLine
                                        key={p.id}
                                        green
                                        iso={p.starts_at}
                                        title={
                                            <>
                                                {LOCATION}
                                                {p.role && <span className="font-medium text-ink-soft dark:text-slate-400"> · {p.role}</span>}
                                            </>
                                        }
                                        sub={<span className="tabular-nums">{timeRange(p)}</span>}
                                    >
                                        {!p.claimedBy && !canManage && (
                                            <RowButton icon={<HandGrabbingIcon weight="bold" aria-hidden="true" className="size-4" />} onClick={() => claim(p, role as Member)}>
                                                {t('open.claim')}
                                            </RowButton>
                                        )}
                                        {mine && (
                                            <>
                                                <Pill tone="emerald">{t('open.yours')}</Pill>
                                                <RowButton tone="ghost" onClick={() => release(p)}>
                                                    {t('open.release')}
                                                </RowButton>
                                            </>
                                        )}
                                        {canManage && p.claimedBy && (
                                            <>
                                                <span className="text-caption break-words text-ink-soft dark:text-slate-400">{t('open.claimedBy', { name: NAMES[p.claimedBy] })}</span>
                                                <RowButton icon={<CalendarPlusIcon weight="bold" aria-hidden="true" className="size-4" />} onClick={() => addToRota(p)}>
                                                    {t('open.toRota')}
                                                </RowButton>
                                            </>
                                        )}
                                        {canManage && (
                                            <RowButton tone="danger" label={t('open.deleteTitle')} onClick={() => remove(p)} icon={<TrashIcon weight="bold" aria-hidden="true" className="size-4" />} />
                                        )}
                                    </ShiftLine>
                                );
                            })}
                        </ul>
                    )}
                    {!canManage && firstFree && (
                        <Action quiet icon={LightningIcon} onClick={() => race(firstFree, rival)}>
                            {fill(c.race, { name: NAMES[rival] })}
                        </Action>
                    )}
                </Panel>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </div>

            {/* The rota: what "Add to rota" changes, with the rota's own rest warnings. */}
            <Panel title={`${c.rota} · ${LOCATION}`} className="self-start">
                <ul className="space-y-1">
                    {[...rota]
                        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
                        .map((r) => {
                            const flag = (flags.get(r.id) ?? []).find((i) => i.kind === 'short-rest');
                            return (
                                <ShiftLine key={r.id} iso={r.starts_at} title={NAMES[r.user_id]} sub={timeRange(r)} highlight={r.id.startsWith('o')}>
                                    {flag && flag.kind === 'short-rest' && <Pill tone="amber">{t('rest.short', { h: flag.hours })}</Pill>}
                                </ShiftLine>
                            );
                        })}
                </ul>
            </Panel>
        </div>
    );
}
