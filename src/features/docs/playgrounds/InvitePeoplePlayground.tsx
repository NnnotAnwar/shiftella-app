import { useState } from 'react';
import { ArrowClockwiseIcon, PaperPlaneTiltIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { BASE_LANGUAGE, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { CONTRACT_TYPES, DPC_MAX_AVG_WEEKLY_HOURS, DPP_MAX_HOURS_PER_YEAR, rotaNoticeDays, type ContractType } from '@shared/labourLaw';
import { inviteErrorMessage } from '@features/admin/inviteErrors';
import { Action, Choice, Outcome, Panel, type Tone } from './kit';
import { ORG } from './attendanceKit';
import { Pill } from './scheduleKit';
import { IconButton, LimitMeter, PEOPLE, Suggestions, TextField, canAddOne, fill, fullName, limitOf, planLabel, type PersonId, type PlanPick } from './setupKit';

/**
 * --- PLAYGROUND: invite people (article invite-people) ---
 * Team → Employees of the sample café with the app's invite form
 * (InviteEmployeeForm.tsx) and the checks it really goes through:
 *   • the Invite button first asks the plan (AdminPage: entitlements canAdd →
 *     the upgrade nudge, "ask the owner" unless you are the owner);
 *   • the form needs an "@" (admin.inviteEmailRequired) and offers only roles
 *     below yours, lowest first;
 *   • the server (invite-employee) refuses at the member limit, then an address
 *     that already has an account — translated by inviteErrorMessage();
 *   • an invited person is in the team at once (the profile is made with the
 *     invitation), so they count toward the plan; there is no separate resend —
 *     remove them and invite again;
 *   • the pencil sets the contract type (HPP by default, every plan).
 * Nothing is sent.
 */

type Level = 'Head Admin' | 'Admin' | 'Manager' | 'Supervisor' | 'Employee';
/** org_roles.sort of the preset roles (_seed_org_roles). */
const SORT: Record<Level, number> = { 'Head Admin': 40, Admin: 30, Manager: 20, Supervisor: 10, Employee: 0 };
const LEVELS = Object.keys(SORT) as Level[];

interface Member {
    key: string;
    first: string;
    last: string;
    email: string;
    level: Level;
    contract: ContractType;
    invited?: boolean;
}

const fromSample = (id: PersonId, level: Level, contract: ContractType = 'hpp'): Member => ({
    key: id,
    first: PEOPLE[id].first,
    last: PEOPLE[id].last,
    email: PEOPLE[id].email,
    level,
    contract,
});
const START: Member[] = [fromSample('eva', 'Head Admin'), fromSample('jakub', 'Admin'), fromSample('tomas', 'Manager'), fromSample('klara', 'Employee', 'dpp')];
const ME: Record<'eva' | 'jakub', Level> = { eva: 'Head Admin', jakub: 'Admin' };

interface Copy {
    plan: string;
    me: string;
    owner: string;
    people: string;
    noLimit: string;
    sent: string;
    sentWhy: string;
    countsWhy: string;
    emailLang: Record<'cs' | 'en', string>;
    pending: string;
    resend: string;
    resendWhy: string;
    remove: string;
    removed: string;
    removedWhy: string;
    nudgeOwnerWhy: string;
    nudgeAdminWhy: string;
    limitFormWhy: string;
    existsWhy: string;
    noAtWhy: string;
    roleHint: string;
    tryEmail: string;
    contractWhy: Record<ContractType, string>;
    warnOnly: string;
    you: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        plan: 'Tarif organizace',
        me: 'Zvete jako',
        owner: 'vlastník',
        people: 'Lidé v tarifu',
        noLimit: 'bez limitu',
        sent: 'Pozvánka odešla na {email}',
        sentWhy: 'Přijde e-mail ({lang}) s odkazem; tam si zvolí uživatelské jméno a heslo. Do rozpisu místa je přidáte v sekci Rozpis, typ smlouvy tužkou.',
        countsWhy: ' Už teď se počítá mezi lidi v tarifu.',
        emailLang: { cs: 'česky', en: 'anglicky' },
        pending: 'Pozvánka odeslána',
        resend: 'Poslat znovu',
        resendWhy: 'Dokud {name} pozvánku nepřijme, stačí ho pozvat znovu stejným e-mailem — přijde nový odkaz. Kdo ji nepřijme do 14 dnů a nemá v rozpisu žádnou směnu, z týmu sám zmizí.',
        remove: 'Odebrat',
        removed: 'Odebráno: {name}',
        removedWhy: 'Odkaz z pozvánky přestane fungovat a v tarifu se uvolní místo.',
        nudgeOwnerWhy: 'V aplikaci má tahle zpráva tlačítko „{seePlans}“, které otevře Předplatné. Místo také uvolníte odebráním člověka.',
        nudgeAdminWhy: 'Tarif mění jen vlastník organizace. Místo uvolníte odebráním člověka.',
        limitFormWhy: 'Server kontroluje limit znovu při odeslání — třeba když se tarif změnil, zatímco byl formulář otevřený.',
        existsWhy: 'Jeden e-mail patří jen jednomu účtu. Ten člověk už v Shiftelle je.',
        noAtWhy: 'Pozvánka jde e-mailem, takže adresa musí obsahovat „@“.',
        roleHint: 'Jen role pod vaší vlastní.',
        tryEmail: 'Zkuste:',
        contractWhy: {
            hpp: 'Pracovní smlouva je výchozí. Rozpis by měl být známý {days} dní předem.',
            dpp: 'U DPP stačí rozpis {days} dny předem a hlídá se strop {cap} hodin za rok.',
            dpc: 'U DPČ stačí rozpis {days} dny předem a hlídá se průměr nejvýš {cap} hodin týdně.',
        },
        warnOnly: ' Na tarifu Team a vyšším na to rozpis upozorní — nikdy nic neblokuje.',
        you: 'vy',
    },
    en: {
        plan: 'Organization’s plan',
        me: 'Inviting as',
        owner: 'owner',
        people: 'People on the plan',
        noLimit: 'no limit',
        sent: 'Invitation sent to {email}',
        sentWhy: 'An email ({lang}) brings a link; there they pick a username and password. Add them to a location’s rota in Schedule, and set the contract type with the pencil.',
        countsWhy: ' They already count as one of your people.',
        emailLang: { cs: 'in Czech', en: 'in English' },
        pending: 'Invitation sent',
        resend: 'Send again',
        resendWhy: 'Until {name} accepts, just invite the same e-mail again — a fresh link goes out. Anyone who hasn\'t accepted within 14 days and has no shift on the rota leaves the team on their own.',
        remove: 'Remove',
        removed: '{name} removed',
        removedWhy: 'The invitation link stops working and a place on the plan frees up.',
        nudgeOwnerWhy: 'In the app this message has a “{seePlans}” button that opens Subscription. Removing someone frees a place too.',
        nudgeAdminWhy: 'Only the organization’s owner can change the plan. Removing someone frees a place.',
        limitFormWhy: 'The server checks the limit again on sending — say, when the plan changed while the form was open.',
        existsWhy: 'One email belongs to one account only. This person is already in Shiftella.',
        noAtWhy: 'The invitation goes by email, so the address needs an “@”.',
        roleHint: 'Only roles below your own.',
        tryEmail: 'Try:',
        contractWhy: {
            hpp: 'An employment contract is the default. The rota should be out {days} days ahead.',
            dpp: 'On a DPP the rota needs only {days} days’ notice, and the {cap}-hours-a-year cap is watched.',
            dpc: 'On a DPČ the rota needs only {days} days’ notice, and an average of at most {cap} hours a week is watched.',
        },
        warnOnly: ' On Team and above the rota warns about it — it never blocks anything.',
        you: 'you',
    },
    sk: {
        plan: 'Tarif organizácie',
        me: 'Pozývate ako',
        owner: 'vlastník',
        people: 'Ľudia v tarife',
        noLimit: 'bez limitu',
        sent: 'Pozvánka odišla na {email}',
        sentWhy: 'Príde e-mail ({lang}) s odkazom; tam si zvolí používateľské meno a heslo. Do rozpisu miesta ich pridáte v sekcii Rozpis, typ zmluvy ceruzkou.',
        countsWhy: ' Už teraz sa počíta medzi ľudí v tarife.',
        emailLang: { cs: 'po česky', en: 'po anglicky' },
        pending: 'Pozvánka odoslaná',
        resend: 'Poslať znova',
        resendWhy: 'Kým {name} pozvánku neprijme, stačí ho pozvať znova tým istým e-mailom — príde nový odkaz. Kto ju neprijme do 14 dní a nemá v rozpise žiadnu zmenu, z tímu sám zmizne.',
        remove: 'Odobrať',
        removed: 'Odobrané: {name}',
        removedWhy: 'Odkaz z pozvánky prestane fungovať a v tarife sa uvoľní miesto.',
        nudgeOwnerWhy: 'V aplikácii má táto správa tlačidlo „{seePlans}“, ktoré otvorí Predplatné. Miesto uvoľníte aj odobratím človeka.',
        nudgeAdminWhy: 'Tarif mení len vlastník organizácie. Miesto uvoľníte odobratím človeka.',
        limitFormWhy: 'Server kontroluje limit znova pri odoslaní — napríklad keď sa tarif zmenil, kým bol formulár otvorený.',
        existsWhy: 'Jeden e-mail patrí len jednému účtu. Tento človek už v Shiftelle je.',
        noAtWhy: 'Pozvánka ide e-mailom, takže adresa musí obsahovať „@“.',
        roleHint: 'Len roly pod vašou vlastnou.',
        tryEmail: 'Skúste:',
        contractWhy: {
            hpp: 'Pracovná zmluva je predvolená. Rozpis by mal byť známy {days} dní vopred.',
            dpp: 'Pri DPP stačí rozpis {days} dni vopred a stráži sa strop {cap} hodín za rok.',
            dpc: 'Pri DPČ stačí rozpis {days} dni vopred a stráži sa priemer najviac {cap} hodín týždenne.',
        },
        warnOnly: ' Na tarife Team a vyššom na to rozpis upozorní — nikdy nič neblokuje.',
        you: 'vy',
    },
    uk: {
        plan: 'Тариф організації',
        me: 'Запрошуєте як',
        owner: 'власник',
        people: 'Люди в тарифі',
        noLimit: 'без ліміту',
        sent: 'Запрошення надіслано на {email}',
        sentWhy: 'Прийде лист ({lang}) із посиланням; там людина вибере ім’я користувача й пароль. До графіка локації додасте її в розділі Графік, тип договору — олівцем.',
        countsWhy: ' Вона вже рахується серед людей у тарифі.',
        emailLang: { cs: 'чеською', en: 'англійською' },
        pending: 'Запрошення надіслано',
        resend: 'Надіслати ще раз',
        resendWhy: 'Поки {name} не прийме запрошення, просто запросіть ту саму адресу ще раз — прийде нове посилання. Хто не прийме його за 14 днів і не має змін у графіку, зникне з команди сам.',
        remove: 'Видалити',
        removed: 'Видалено: {name}',
        removedWhy: 'Посилання із запрошення перестане працювати, а в тарифі звільниться місце.',
        nudgeOwnerWhy: 'У застосунку це повідомлення має кнопку «{seePlans}», що відкриває Підписку. Місце також звільнить видалення людини.',
        nudgeAdminWhy: 'Тариф змінює лише власник організації. Місце звільнить видалення людини.',
        limitFormWhy: 'Сервер перевіряє ліміт ще раз під час надсилання — скажімо, якщо тариф змінився, поки форма була відкрита.',
        existsWhy: 'Одна е-пошта належить лише одному обліковому запису. Ця людина вже є в Shiftella.',
        noAtWhy: 'Запрошення йде е-поштою, тож адреса має містити «@».',
        roleHint: 'Лише ролі нижче за вашу.',
        tryEmail: 'Спробуйте:',
        contractWhy: {
            hpp: 'Трудовий договір — типовий. Графік має бути відомий за {days} днів.',
            dpp: 'Для DPP графік достатньо оголосити за {days} дні, і стежиться ліміт {cap} годин на рік.',
            dpc: 'Для DPČ графік достатньо оголосити за {days} дні, і стежиться середнє не більше {cap} годин на тиждень.',
        },
        warnOnly: ' На тарифі Team і вище графік про це попереджає — нічого не блокує.',
        you: 'ви',
    },
};

interface Result {
    at: 'top' | 'form' | 'list';
    tone: Tone;
    title: string;
    why?: string;
}

const nameOf = (m: Member) => fullName(m) || m.email.split('@')[0];

export default function InvitePeoplePlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [plan, setPlan] = useState<PlanPick>('free');
    const [me, setMe] = useState<'eva' | 'jakub'>('jakub');
    const [members, setMembers] = useState<Member[]>(START);
    const [formOpen, setFormOpen] = useState(false);
    const [email, setEmail] = useState('');
    const [first, setFirst] = useState('');
    const [last, setLast] = useState('');
    const [picked, setPicked] = useState<Level | null>(null);
    const [editing, setEditing] = useState<string | null>(null);
    const [result, setResult] = useState<Result | null>(null);

    const myRank = SORT[ME[me]];
    const isOwner = me === 'eva';
    // InviteEmployeeForm: roles below yours, lowest first; the lowest is preselected.
    const roleOptions = LEVELS.filter((l) => SORT[l] < myRank).sort((a, b) => SORT[a] - SORT[b]);
    const role = picked && roleOptions.includes(picked) ? picked : roleOptions[0];
    const levelName = (l: Level) => t(`roles.levelName.${l}` as TranslationKey);
    const max = limitOf(plan, 'members');
    const say = (r: Result) => setResult(r);

    const openForm = () => {
        setEditing(null);
        if (canAddOne(plan, 'members', members.length)) {
            setFormOpen(true);
            return setResult(null);
        }
        // useUpgradeNudge(): the limit message, plus "ask the owner" for everyone else.
        const message = `${t('billing.limitReached.members')}${isOwner ? '' : ` ${t('billing.askOwner')}`}`;
        setFormOpen(false);
        say({ at: 'top', tone: 'warn', title: message, why: isOwner ? fill(c.nudgeOwnerWhy, { seePlans: t('billing.seePlans') }) : c.nudgeAdminWhy });
    };

    // Not accepted yet → the same invite form sends a fresh link (invite-employee re-sends).
    const resend = (m: Member) => say({ at: 'list', tone: 'ok', title: fill(c.sent, { email: m.email }), why: fill(c.resendWhy, { name: nameOf(m) }) });
    const send = () => {
        const address = email.trim().toLowerCase();
        if (!address.includes('@')) return say({ at: 'form', tone: 'error', title: t('admin.inviteEmailRequired'), why: c.noAtWhy });
        // invite-employee: member limit first, then an existing account.
        if (!canAddOne(plan, 'members', members.length)) {
            return say({ at: 'form', tone: 'error', title: inviteErrorMessage({ code: 'PLAN_LIMIT_MEMBERS', limit: max ?? undefined }, t, t('admin.inviteSendError')), why: c.limitFormWhy });
        }
        // Invited but not accepted yet: the same form sends the invitation again.
        const pending = members.find((m) => m.email === address && m.invited);
        if (pending) {
            setFormOpen(false);
            setEmail('');
            return resend(pending);
        }
        if (members.some((m) => m.email === address)) {
            return say({ at: 'form', tone: 'error', title: inviteErrorMessage({ code: 'email_exists' }, t, t('admin.inviteSendError')), why: c.existsWhy });
        }
        const m: Member = { key: `n${members.length}-${address}`, first: first.trim(), last: last.trim(), email: address, level: role, contract: 'hpp', invited: true };
        setMembers((l) => [...l, m]);
        setFormOpen(false);
        setEmail('');
        setFirst('');
        setLast('');
        setPicked(null);
        const why = fill(c.sentWhy, { lang: c.emailLang[BASE_LANGUAGE[language]] }) + (max !== null ? c.countsWhy : '');
        say({ at: 'list', tone: 'ok', title: fill(c.sent, { email: address }), why });
    };

    const remove = (m: Member) => {
        setMembers((l) => l.filter((x) => x.key !== m.key));
        if (editing === m.key) setEditing(null);
        say({ at: 'list', tone: 'info', title: fill(c.removed, { name: nameOf(m) }), why: c.removedWhy });
    };
    const setContract = (m: Member, type: ContractType) => {
        setMembers((l) => l.map((x) => (x.key === m.key ? { ...x, contract: type } : x)));
        const days = rotaNoticeDays(type);
        const cap = type === 'dpp' ? DPP_MAX_HOURS_PER_YEAR : DPC_MAX_AVG_WEEKLY_HOURS;
        say({ at: 'list', tone: 'ok', title: `${nameOf(m)}: ${t(`contract.long.${type}` as TranslationKey)}`, why: fill(c.contractWhy[type], { days, cap }) + c.warnOnly });
    };

    const outcomeAt = (at: Result['at']) => (result?.at === at ? <Outcome tone={result.tone} title={result.title} why={result.why} /> : null);

    return (
        <div className="space-y-3">
            {/* THE SITUATION: plan and who is inviting */}
            <div className="grid gap-3 @xl:grid-cols-2">
                <Choice
                    label={c.plan}
                    value={plan}
                    onChange={(p) => {
                        setPlan(p);
                        setResult(null);
                    }}
                    options={(['beta', 'free', 'team'] as PlanPick[]).map((p) => ({ value: p, label: planLabel(p, language, t) }))}
                />
                <Choice
                    label={c.me}
                    value={me}
                    onChange={(v) => {
                        setMe(v);
                        setEditing(null);
                        setResult(null);
                    }}
                    options={(['jakub', 'eva'] as const).map((id) => ({
                        value: id,
                        label: `${fullName(PEOPLE[id])} · ${levelName(ME[id])}${id === 'eva' ? ` (${c.owner})` : ''}`,
                    }))}
                />
            </div>
            {plan === 'beta' && <p className="rounded-lg bg-emerald-500/8 px-2.5 py-2 text-caption text-pretty text-emerald-800 dark:text-emerald-200">{t('billing.betaHint')}</p>}

            <div className="grid gap-3 @3xl:grid-cols-2">
                {/* THE APP'S LIST: Team → Employees */}
                <Panel title={`${ORG[language]} · ${t('admin.tabEmployees')}`}>
                    <LimitMeter used={members.length} max={max} label={c.people} none={c.noLimit} />
                    <Action icon={PaperPlaneTiltIcon} onClick={openForm}>
                        {t('admin.inviteEmployee')}
                    </Action>
                    {outcomeAt('top')}
                    <ul className="space-y-1.5">
                        {members.map((m) => {
                            const self = m.key === me;
                            const below = SORT[m.level] < myRank;
                            return (
                                <li key={m.key} className="space-y-2 rounded-xl bg-white/70 p-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                                        <div className="min-w-0 flex-1 basis-40">
                                            <p className="text-meta font-semibold break-words text-ink dark:text-white">
                                                {nameOf(m)}
                                                {self && <span className="font-normal text-ink-soft dark:text-slate-400"> ({c.you})</span>}
                                            </p>
                                            <p className="text-caption break-all text-ink-soft dark:text-slate-400">{m.email}</p>
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                <Pill tone="emerald">{levelName(m.level)}</Pill>
                                                <Pill tone="ink">{t(`contract.short.${m.contract}` as TranslationKey)}</Pill>
                                                {m.invited && <Pill tone="amber">{c.pending}</Pill>}
                                            </div>
                                        </div>
                                        {below && (
                                            <div className="ml-auto flex shrink-0 flex-wrap items-center gap-0.5">
                                                {m.invited && (
                                                    <IconButton label={c.resend} onClick={() => resend(m)}>
                                                        <ArrowClockwiseIcon weight="bold" className="size-4" />
                                                    </IconButton>
                                                )}
                                                <IconButton label={t('common.edit')} onClick={() => setEditing(editing === m.key ? null : m.key)}>
                                                    <PencilSimpleIcon weight="bold" className="size-4" />
                                                </IconButton>
                                                {m.invited && (
                                                    <IconButton danger label={c.remove} onClick={() => remove(m)}>
                                                        <TrashIcon weight="bold" className="size-4" />
                                                    </IconButton>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    {editing === m.key && (
                                        <Choice
                                            label={t('contract.type')}
                                            value={m.contract}
                                            onChange={(v) => setContract(m, v)}
                                            options={CONTRACT_TYPES.map((x) => ({ value: x, label: t(`contract.long.${x}` as TranslationKey) }))}
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {outcomeAt('list')}
                </Panel>

                {/* THE APP'S FORM: Invite Employee */}
                {formOpen && (
                    <Panel title={`${t('admin.inviteEmployee')} · ${t('admin.inviteSubtitle')}`}>
                        <TextField type="email" label={t('profile.field.email')} value={email} onChange={setEmail} placeholder="new.member@example.com" />
                        <Suggestions
                            label={c.tryEmail}
                            items={[{ value: PEOPLE.jana.email }, { value: 'ondrej.benes@example.com' }, { value: PEOPLE.tomas.email }, { value: 'jana.vesela' }]}
                            onPick={(v) => {
                                setEmail(v);
                                if (v === PEOPLE.jana.email) {
                                    setFirst(PEOPLE.jana.first);
                                    setLast(PEOPLE.jana.last);
                                }
                            }}
                        />
                        <div className="grid gap-2 @sm:grid-cols-2">
                            <TextField label={t('profile.field.firstName')} value={first} onChange={setFirst} placeholder="Jana" />
                            <TextField label={t('profile.field.lastName')} value={last} onChange={setLast} placeholder="Veselá" />
                        </div>
                        <div className="space-y-1">
                            <Choice label={t('profile.field.role')} value={role} onChange={setPicked} options={roleOptions.map((l) => ({ value: l, label: levelName(l) }))} />
                            <p className="text-caption text-ink-soft dark:text-slate-400">{c.roleHint}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Action icon={PaperPlaneTiltIcon} onClick={send}>
                                {t('admin.sendInvite')}
                            </Action>
                            <Action
                                quiet
                                onClick={() => {
                                    setFormOpen(false);
                                    setResult(null);
                                }}
                            >
                                {t('common.cancel')}
                            </Action>
                        </div>
                        {outcomeAt('form')}
                    </Panel>
                )}
            </div>
        </div>
    );
}
