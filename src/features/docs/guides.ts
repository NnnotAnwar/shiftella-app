import type { Language } from '@shared/i18n/translations';

/**
 * --- DOCS: LABOUR-LAW GUIDES (all four languages) ---
 * The Czech originals are also static SEO pages (/pruvodce/*.html); here they
 * are data so the public docs page (/docs) shows them in the reader's language.
 * Inline markup in any string: **bold** and [link text](/path). Nothing else.
 * The law is Czech law in every language: § references stay, Czech terms (DPP,
 * DPČ, zákoník práce) are kept and explained on first use.
 */
export type GuideId = 'breaks-and-rest' | 'rota-in-advance' | 'excel-or-app';

export type GuideBlock =
    | { kind: 'h2'; text: string }
    | { kind: 'p'; text: string }
    | { kind: 'list'; items: string[] }
    | { kind: 'table'; caption?: string; head: string[]; rows: string[][] }
    | { kind: 'note'; text: string };

export interface GuideText {
    /** Short name for menus and cards. */
    title: string;
    /** The page headline. */
    headline: string;
    /** Small label above the headline, e.g. "Zákoník práce" / "Comparison". */
    eyebrow: string;
    /** One or two sentences under the headline (the lead). */
    lead: string;
    /** One line for cards and search results. */
    summary: string;
    /** Big-number cards shown under the lead (optional). */
    stats?: { value: string; label: string }[];
    blocks: GuideBlock[];
    /** Questions and answers at the end, if the original has an FAQ. */
    faq?: { q: string; a: string }[];
}

export interface Guide {
    id: GuideId;
    /** The Czech static page with the same guide (kept for search engines). */
    czechPage: string;
    content: Record<Language, GuideText>;
}

/* ------------------------------------------------------------------------ */
/* Přestávky a odpočinek                                                    */
/* ------------------------------------------------------------------------ */

const breaksAndRest: Guide = {
    id: 'breaks-and-rest',
    czechPage: '/pruvodce/prestavky-a-odpocinek.html',
    content: {
        cs: {
            title: 'Přestávky a odpočinek',
            headline: 'Přestávky v práci a odpočinek mezi směnami',
            eyebrow: 'Průvodce zákoníkem práce',
            lead: 'Čtyři čísla, která by měl znát každý, kdo píše rozpis směn: 6 hodin do přestávky, 11 hodin mezi směnami, 35 hodin volna v týdnu a nejvýš 12 hodin na směně.',
            summary: 'Kdy patří přestávka na jídlo a oddech, kolik hodin odpočinku musí být mezi směnami a v týdnu a jak dlouhá smí být směna.',
            stats: [
                { value: '6 h', label: 'nejvýš bez přestávky, pak aspoň 30 minut' },
                { value: '11 h', label: 'odpočinku mezi koncem a začátkem směny' },
                { value: '35 h', label: 'nepřetržitého volna v každém týdnu' },
                { value: '12 h', label: 'nejdelší povolená směna' },
            ],
            blocks: [
                { kind: 'h2', text: 'Přestávka na jídlo a oddech' },
                {
                    kind: 'p',
                    text: 'Nejdéle po **6 hodinách nepřetržité práce** musí dostat zaměstnanec přestávku na jídlo a oddech v délce aspoň **30 minut**. Mladiství (do 18 let) ji mají nejpozději po 4,5 hodinách. (§ 88 zákoníku práce)',
                },
                {
                    kind: 'list',
                    items: [
                        'Přestávku můžete rozdělit na víc částí, jedna z nich ale musí trvat aspoň 15 minut.',
                        'Přestávka se **nezapočítává do pracovní doby**. Osmihodinová směna s půlhodinovou přestávkou tedy trvá 8,5 hodiny.',
                        'U práce, kterou nejde přerušit (například jediný člověk na pokladně, obsluha stroje), musí mít člověk přiměřenou dobu na jídlo a oddech i bez přerušení provozu. Ta se do pracovní doby započítává.',
                        'Přestávka nesmí být na začátku ani na konci směny.',
                    ],
                },
                { kind: 'h2', text: 'Odpočinek mezi směnami' },
                {
                    kind: 'p',
                    text: 'Mezi koncem jedné směny a začátkem další musí mít zaměstnanec aspoň **11 hodin nepřetržitého odpočinku** během 24 hodin po sobě jdoucích. Mladiství aspoň 12 hodin. (§ 90 zákoníku práce)',
                },
                {
                    kind: 'p',
                    text: 'Typická chyba v rozpisu: zavírací směna do 23:00 a ranní otevírání v 7:00. Mezi nimi je jen 8 hodin. Zkrácení na 8 hodin zákon připouští jen ve výjimečných případech (například nepřetržité provozy nebo naléhavé opravy) a další odpočinek se pak musí o zkrácenou dobu prodloužit.',
                },
                { kind: 'h2', text: 'Odpočinek v týdnu' },
                {
                    kind: 'p',
                    text: 'Každý týden musí mít zaměstnanec aspoň **35 hodin nepřetržitého odpočinku**, mladiství 48 hodin. Výjimečně lze odpočinek zkrátit až na 24 hodin, ale za dva týdny dohromady musí dát aspoň 70 hodin. (§ 92 zákoníku práce)',
                },
                {
                    kind: 'p',
                    text: 'V praxi to znamená: kdo pracuje šest dnů v řadě, potřebuje sedmý den volno a k němu přiměřeně dlouhý odpočinek kolem. Sedm směn v řadě je skoro vždy problém.',
                },
                { kind: 'h2', text: 'Délka směny' },
                {
                    kind: 'p',
                    text: 'Směna smí trvat **nejvýš 12 hodin**. Do délky směny se nepočítá přestávka na jídlo a oddech. Dvanáctihodinové směny jsou běžné v nepřetržitých provozech, v gastru a obchodě je obvyklá směna 6 až 10 hodin. (§ 83 zákoníku práce)',
                },
                { kind: 'h2', text: 'Platí to i pro brigádníky na DPP a DPČ?' },
                {
                    kind: 'p',
                    text: 'Ano. Přestávky, odpočinek mezi směnami i v týdnu a délka směny platí stejně pro zaměstnance v pracovním poměru i pro lidi na dohodu. U dohod se navíc hlídá roční limit hodin: spočítejte si ho v [kalkulačce DPP](/docs/dpp-calculator).',
                },
                { kind: 'h2', text: 'Jak to hlídat v rozpisu' },
                {
                    kind: 'p',
                    text: 'V tabulce se tyhle chyby hledají těžko: musíte porovnávat konec jedné směny se začátkem další u každého člověka zvlášť. Aplikace na směny to umí za vás. Shiftella při plánování upozorní na méně než 11 hodin mezi směnami, šest dnů v řadě, směnu delší než 12 hodin a limity DPP a DPČ. Jen upozorní, nikdy nic nezablokuje, rozhodnutí zůstává na vedoucím.',
                },
                {
                    kind: 'note',
                    text: 'Text je obecný přehled a nenahrazuje právní poradu. Výjimky platí například pro zemědělství, nepřetržité provozy nebo práci přesčas.',
                },
            ],
            faq: [
                {
                    q: 'Kdy má zaměstnanec nárok na přestávku?',
                    a: 'Nejdéle po 6 hodinách nepřetržité práce musí dostat přestávku na jídlo a oddech aspoň 30 minut. Mladiství nejpozději po 4,5 hodinách. Přestávka se do pracovní doby nezapočítává.',
                },
                {
                    q: 'Kolik hodin musí být mezi směnami?',
                    a: 'Aspoň 11 hodin nepřetržitého odpočinku během 24 hodin po sobě jdoucích, u mladistvých 12 hodin. Na 8 hodin lze odpočinek zkrátit jen ve výjimečných případech.',
                },
                { q: 'Jak dlouhá může být směna?', a: 'Nejvýše 12 hodin, bez přestávky na jídlo a oddech.' },
            ],
        },
        en: {
            title: 'Breaks and rest',
            headline: 'Breaks at work and rest between shifts',
            eyebrow: 'Czech Labour Code guide',
            lead: 'Four numbers everyone who writes a rota should know: 6 hours until a break, 11 hours between shifts, 35 hours off every week and at most 12 hours per shift.',
            summary: 'When a meal and rest break is due, how many hours of rest there must be between shifts and in a week, and how long a shift may be.',
            stats: [
                { value: '6 h', label: 'at most without a break, then at least 30 minutes' },
                { value: '11 h', label: 'of rest between the end of one shift and the start of the next' },
                { value: '35 h', label: 'of uninterrupted time off every week' },
                { value: '12 h', label: 'the longest shift allowed' },
            ],
            blocks: [
                { kind: 'h2', text: 'Meal and rest break' },
                {
                    kind: 'p',
                    text: 'After **6 hours of continuous work** at the latest, an employee must get a meal and rest break of at least **30 minutes**. Young workers (under 18) get it after 4.5 hours at the latest. (§ 88 of the Czech Labour Code)',
                },
                {
                    kind: 'list',
                    items: [
                        'You can split the break into several parts, but one of them must last at least 15 minutes.',
                        'The break **does not count as working time**. An eight-hour shift with a half-hour break therefore lasts 8.5 hours.',
                        'For work that cannot be interrupted (for example a single person on the till, or someone running a machine), the person must get a reasonable time to eat and rest without operations stopping. That time counts as working time.',
                        'The break must not be at the start or at the end of a shift.',
                    ],
                },
                { kind: 'h2', text: 'Rest between shifts' },
                {
                    kind: 'p',
                    text: 'Between the end of one shift and the start of the next, an employee must have at least **11 hours of uninterrupted rest** within any 24 consecutive hours. Young workers at least 12 hours. (§ 90 of the Czech Labour Code)',
                },
                {
                    kind: 'p',
                    text: 'A typical rota mistake: a closing shift until 23:00 and the morning opening at 7:00. That leaves only 8 hours in between. The law allows cutting the rest to 8 hours only in exceptional cases (for example continuous operations or urgent repairs), and the next rest period must then be extended by the time that was cut.',
                },
                { kind: 'h2', text: 'Weekly rest' },
                {
                    kind: 'p',
                    text: 'Every week an employee must have at least **35 hours of uninterrupted rest**, young workers 48 hours. Exceptionally the rest can be cut to as little as 24 hours, but over two weeks together it must add up to at least 70 hours. (§ 92 of the Czech Labour Code)',
                },
                {
                    kind: 'p',
                    text: 'In practice this means: someone who works six days in a row needs the seventh day off, with a reasonably long rest around it. Seven shifts in a row are almost always a problem.',
                },
                { kind: 'h2', text: 'Shift length' },
                {
                    kind: 'p',
                    text: 'A shift may last **at most 12 hours**. The meal and rest break does not count towards the shift length. Twelve-hour shifts are common in continuous operations; in hospitality and retail a usual shift is 6 to 10 hours. (§ 83 of the Czech Labour Code)',
                },
                { kind: 'h2', text: 'Does this also apply to casual workers on DPP and DPČ?' },
                {
                    kind: 'p',
                    text: 'Yes. Breaks, rest between shifts and in the week, and shift length apply the same way to employees on a regular employment contract and to people on an agreement: DPP (agreement to complete a job — a Czech short-term contract) or DPČ (agreement to perform work). For these agreements there is also an annual limit on hours to watch: work it out in the [DPP calculator](/docs/dpp-calculator).',
                },
                { kind: 'h2', text: 'How to keep track in the rota' },
                {
                    kind: 'p',
                    text: 'In a spreadsheet these mistakes are hard to spot: you have to compare the end of one shift with the start of the next, person by person. A shift app does it for you. While you plan, Shiftella warns you about less than 11 hours between shifts, six days in a row, a shift longer than 12 hours and the DPP and DPČ limits. It only warns and never blocks anything; the decision stays with the manager.',
                },
                {
                    kind: 'note',
                    text: 'This text is a general overview and is not legal advice. Exceptions apply, for example, to agriculture, continuous operations and overtime work.',
                },
            ],
            faq: [
                {
                    q: 'When is an employee entitled to a break?',
                    a: 'After 6 hours of continuous work at the latest, they must get a meal and rest break of at least 30 minutes. Young workers after 4.5 hours at the latest. The break does not count as working time.',
                },
                {
                    q: 'How many hours must there be between shifts?',
                    a: 'At least 11 hours of uninterrupted rest within 24 consecutive hours, 12 hours for young workers. The rest can be cut to 8 hours only in exceptional cases.',
                },
                { q: 'How long can a shift be?', a: 'At most 12 hours, not counting the meal and rest break.' },
            ],
        },
        sk: {
            title: 'Prestávky a odpočinok',
            headline: 'Prestávky v práci a odpočinok medzi zmenami',
            eyebrow: 'Sprievodca českým Zákonníkom práce',
            lead: 'Štyri čísla, ktoré by mal poznať každý, kto píše rozpis zmien: 6 hodín do prestávky, 11 hodín medzi zmenami, 35 hodín voľna v týždni a najviac 12 hodín na zmene.',
            summary: 'Kedy patrí prestávka na jedenie a oddych, koľko hodín odpočinku musí byť medzi zmenami a v týždni a ako dlho smie trvať zmena podľa českého Zákonníka práce.',
            stats: [
                { value: '6 h', label: 'najviac bez prestávky, potom aspoň 30 minút' },
                { value: '11 h', label: 'odpočinku medzi koncom a začiatkom zmeny' },
                { value: '35 h', label: 'nepretržitého voľna v každom týždni' },
                { value: '12 h', label: 'najdlhšia povolená zmena' },
            ],
            blocks: [
                { kind: 'h2', text: 'Prestávka na jedenie a oddych' },
                {
                    kind: 'p',
                    text: 'Najneskôr po **6 hodinách nepretržitej práce** musí zamestnanec dostať prestávku na jedenie a oddych v dĺžke aspoň **30 minút**. Mladiství (do 18 rokov) ju majú najneskôr po 4,5 hodinách. (§ 88 českého Zákonníka práce)',
                },
                {
                    kind: 'list',
                    items: [
                        'Prestávku môžete rozdeliť na viac častí, jedna z nich však musí trvať aspoň 15 minút.',
                        'Prestávka sa **nezapočítava do pracovného času**. Osemhodinová zmena s polhodinovou prestávkou teda trvá 8,5 hodiny.',
                        'Pri práci, ktorú nemožno prerušiť (napríklad jediný človek na pokladni, obsluha stroja), musí mať človek primeraný čas na jedenie a oddych aj bez prerušenia prevádzky. Ten sa do pracovného času započítava.',
                        'Prestávka nesmie byť na začiatku ani na konci zmeny.',
                    ],
                },
                { kind: 'h2', text: 'Odpočinok medzi zmenami' },
                {
                    kind: 'p',
                    text: 'Medzi koncom jednej zmeny a začiatkom ďalšej musí mať zamestnanec aspoň **11 hodín nepretržitého odpočinku** počas 24 hodín po sebe idúcich. Mladiství aspoň 12 hodín. (§ 90 českého Zákonníka práce)',
                },
                {
                    kind: 'p',
                    text: 'Typická chyba v rozpise: zatváracia zmena do 23:00 a ranné otváranie o 7:00. Medzi nimi je len 8 hodín. Skrátenie na 8 hodín zákon pripúšťa len vo výnimočných prípadoch (napríklad nepretržité prevádzky alebo naliehavé opravy) a ďalší odpočinok sa potom musí o skrátený čas predĺžiť.',
                },
                { kind: 'h2', text: 'Odpočinok v týždni' },
                {
                    kind: 'p',
                    text: 'Každý týždeň musí mať zamestnanec aspoň **35 hodín nepretržitého odpočinku**, mladiství 48 hodín. Výnimočne možno odpočinok skrátiť až na 24 hodín, ale za dva týždne spolu musí dať aspoň 70 hodín. (§ 92 českého Zákonníka práce)',
                },
                {
                    kind: 'p',
                    text: 'V praxi to znamená: kto pracuje šesť dní za sebou, potrebuje siedmy deň voľno a k nemu primerane dlhý odpočinok okolo. Sedem zmien za sebou je takmer vždy problém.',
                },
                { kind: 'h2', text: 'Dĺžka zmeny' },
                {
                    kind: 'p',
                    text: 'Zmena smie trvať **najviac 12 hodín**. Do dĺžky zmeny sa nepočíta prestávka na jedenie a oddych. Dvanásťhodinové zmeny sú bežné v nepretržitých prevádzkach, v gastre a obchode je obvyklá zmena 6 až 10 hodín. (§ 83 českého Zákonníka práce)',
                },
                { kind: 'h2', text: 'Platí to aj pre brigádnikov na DPP a DPČ?' },
                {
                    kind: 'p',
                    text: 'Áno. Prestávky, odpočinok medzi zmenami aj v týždni a dĺžka zmeny platia rovnako pre zamestnancov v pracovnom pomere aj pre ľudí na dohodu: DPP (dohoda o provedení práce) a DPČ (dohoda o pracovní činnosti) sú české dohody mimo pracovného pomeru. Pri dohodách sa navyše stráži ročný limit hodín: vypočítajte si ho v [kalkulačke DPP](/docs/dpp-calculator).',
                },
                { kind: 'h2', text: 'Ako to strážiť v rozpise' },
                {
                    kind: 'p',
                    text: 'V tabuľke sa tieto chyby hľadajú ťažko: musíte porovnávať koniec jednej zmeny so začiatkom ďalšej pri každom človeku zvlášť. Aplikácia na zmeny to urobí za vás. Shiftella pri plánovaní upozorní na menej ako 11 hodín medzi zmenami, šesť dní za sebou, zmenu dlhšiu ako 12 hodín a limity DPP a DPČ. Len upozorní, nikdy nič nezablokuje, rozhodnutie zostáva na vedúcom.',
                },
                {
                    kind: 'note',
                    text: 'Text je všeobecný prehľad a nenahrádza právnu poradu. Výnimky platia napríklad pre poľnohospodárstvo, nepretržité prevádzky alebo prácu nadčas.',
                },
            ],
            faq: [
                {
                    q: 'Kedy má zamestnanec nárok na prestávku?',
                    a: 'Najneskôr po 6 hodinách nepretržitej práce musí dostať prestávku na jedenie a oddych aspoň 30 minút. Mladiství najneskôr po 4,5 hodinách. Prestávka sa do pracovného času nezapočítava.',
                },
                {
                    q: 'Koľko hodín musí byť medzi zmenami?',
                    a: 'Aspoň 11 hodín nepretržitého odpočinku počas 24 hodín po sebe idúcich, pri mladistvých 12 hodín. Na 8 hodín možno odpočinok skrátiť len vo výnimočných prípadoch.',
                },
                { q: 'Ako dlho môže trvať zmena?', a: 'Najviac 12 hodín, bez prestávky na jedenie a oddych.' },
            ],
        },
        uk: {
            title: 'Перерви та відпочинок',
            headline: 'Перерви на роботі та відпочинок між змінами',
            eyebrow: 'Путівник по Трудовому кодексу ЧР',
            lead: 'Чотири числа, які має знати кожен, хто складає графік змін: 6 годин до перерви, 11 годин між змінами, 35 годин відпочинку щотижня і щонайбільше 12 годин на зміні.',
            summary: 'Коли належить перерва на їжу та відпочинок, скільки годин відпочинку має бути між змінами й за тиждень і якою довгою може бути зміна за Трудовим кодексом ЧР (zákoník práce).',
            stats: [
                { value: '6 год', label: 'щонайбільше без перерви, далі — щонайменше 30 хвилин' },
                { value: '11 год', label: 'відпочинку між кінцем однієї зміни й початком наступної' },
                { value: '35 год', label: 'безперервного відпочинку щотижня' },
                { value: '12 год', label: 'найдовша дозволена зміна' },
            ],
            blocks: [
                { kind: 'h2', text: 'Перерва на їжу та відпочинок' },
                {
                    kind: 'p',
                    text: 'Не пізніше ніж після **6 годин безперервної роботи** працівник має отримати перерву на їжу та відпочинок тривалістю щонайменше **30 хвилин**. Неповнолітні (до 18 років) — не пізніше ніж після 4,5 години. (§ 88 Трудового кодексу ЧР, чеською zákoník práce)',
                },
                {
                    kind: 'list',
                    items: [
                        'Перерву можна поділити на кілька частин, але одна з них має тривати щонайменше 15 хвилин.',
                        'Перерва **не входить до робочого часу**. Тож восьмигодинна зміна з півгодинною перервою триває 8,5 години.',
                        'Якщо роботу неможливо перервати (наприклад, одна людина на касі чи оператор верстата), працівник повинен мати достатньо часу на їжу та відпочинок і без зупинки роботи. Цей час зараховується до робочого часу.',
                        'Перерва не може бути на початку чи в кінці зміни.',
                    ],
                },
                { kind: 'h2', text: 'Відпочинок між змінами' },
                {
                    kind: 'p',
                    text: 'Між кінцем однієї зміни й початком наступної працівник повинен мати щонайменше **11 годин безперервного відпочинку** протягом 24 годин поспіль. Неповнолітні — щонайменше 12 годин. (§ 90 Трудового кодексу ЧР)',
                },
                {
                    kind: 'p',
                    text: 'Типова помилка в графіку: зміна до закриття до 23:00 і ранкове відкриття о 7:00. Між ними лише 8 годин. Скоротити відпочинок до 8 годин закон дозволяє лише у виняткових випадках (наприклад, безперервне виробництво чи термінові ремонти), і тоді наступний відпочинок треба подовжити на скорочений час.',
                },
                { kind: 'h2', text: 'Щотижневий відпочинок' },
                {
                    kind: 'p',
                    text: 'Щотижня працівник повинен мати щонайменше **35 годин безперервного відпочинку**, неповнолітні — 48 годин. У виняткових випадках відпочинок можна скоротити до 24 годин, але за два тижні разом він має становити щонайменше 70 годин. (§ 92 Трудового кодексу ЧР)',
                },
                {
                    kind: 'p',
                    text: 'На практиці це означає: хто працює шість днів поспіль, тому сьомого дня потрібен вихідний і достатньо довгий відпочинок навколо нього. Сім змін поспіль — майже завжди проблема.',
                },
                { kind: 'h2', text: 'Тривалість зміни' },
                {
                    kind: 'p',
                    text: 'Зміна може тривати **щонайбільше 12 годин**. Перерва на їжу та відпочинок до тривалості зміни не зараховується. Дванадцятигодинні зміни звичайні для безперервних виробництв, а в закладах харчування й торгівлі зазвичай працюють зміни від 6 до 10 годин. (§ 83 Трудового кодексу ЧР)',
                },
                { kind: 'h2', text: 'Чи стосується це й тих, хто працює на DPP і DPČ?' },
                {
                    kind: 'p',
                    text: 'Так. Перерви, відпочинок між змінами й за тиждень і тривалість зміни однаково стосуються працівників у трудових відносинах (pracovní poměr) і людей, які працюють за договором: DPP (dohoda o provedení práce — договір про виконання роботи) чи DPČ (dohoda o pracovní činnosti). Для договорів, крім того, діє річний ліміт годин: розрахуйте його в [калькуляторі DPP](/docs/dpp-calculator).',
                },
                { kind: 'h2', text: 'Як стежити за цим у графіку' },
                {
                    kind: 'p',
                    text: 'У таблиці такі помилки шукати важко: треба порівнювати кінець однієї зміни з початком наступної для кожної людини окремо. Застосунок для змін зробить це за вас. Під час планування Shiftella попередить про менше ніж 11 годин між змінами, шість днів поспіль, зміну, довшу за 12 годин, і ліміти DPP та DPČ. Вона лише попереджає й нічого не блокує, рішення залишається за керівником.',
                },
                {
                    kind: 'note',
                    text: 'Текст — загальний огляд і не замінює юридичної консультації. Винятки діють, наприклад, для сільського господарства, безперервних виробництв чи понаднормової роботи.',
                },
            ],
            faq: [
                {
                    q: 'Коли працівник має право на перерву?',
                    a: 'Не пізніше ніж після 6 годин безперервної роботи він має отримати перерву на їжу та відпочинок щонайменше 30 хвилин. Неповнолітні — не пізніше ніж після 4,5 години. Перерва до робочого часу не зараховується.',
                },
                {
                    q: 'Скільки годин має бути між змінами?',
                    a: 'Щонайменше 11 годин безперервного відпочинку протягом 24 годин поспіль, для неповнолітніх — 12 годин. До 8 годин відпочинок можна скоротити лише у виняткових випадках.',
                },
                { q: 'Якою довгою може бути зміна?', a: 'Щонайбільше 12 годин, без урахування перерви на їжу та відпочинок.' },
            ],
        },
    },
};

/* ------------------------------------------------------------------------ */
/* Rozvrh směn předem                                                       */
/* ------------------------------------------------------------------------ */

const rotaInAdvance: Guide = {
    id: 'rota-in-advance',
    czechPage: '/pruvodce/rozvrh-smen-predem.html',
    content: {
        cs: {
            title: 'Rozvrh směn předem',
            headline: 'Rozvrh směn předem: kdy ho musí zaměstnanci dostat',
            eyebrow: 'Průvodce zákoníkem práce',
            lead: 'Rozpis směn na příští týden poslaný v neděli večer do chatu je v Česku běžný, ale zákon chce víc. Tady je, kolik času předem musí lidé rozvrh mít a jak to zvládnout bez stresu.',
            summary: 'Rozvrh pracovní doby musí zaměstnanci dostat písemně aspoň 2 týdny předem, u konta pracovní doby 1 týden a u DPP a DPČ 3 dny.',
            stats: [
                { value: '2 týdny', label: 'zaměstnanci v pracovním poměru' },
                { value: '1 týden', label: 'při kontu pracovní doby' },
                { value: '3 dny', label: 'lidé na DPP a DPČ' },
            ],
            blocks: [
                { kind: 'h2', text: 'Co říká zákon' },
                {
                    kind: 'p',
                    text: 'Zaměstnavatel musí rozvrh pracovní doby **určit písemně** a seznámit s ním zaměstnance **nejpozději 2 týdny před začátkem** období, na které je rozvrh pracovní doby sestaven. U **konta pracovní doby** stačí 1 týden. Pokud se se zaměstnancem dohodnete, může být lhůta jiná. (§ 84 zákoníku práce)',
                },
                {
                    kind: 'p',
                    text: 'Pro lidi na **dohodu o provedení práce a dohodu o pracovní činnosti** platí od roku 2024 lhůta aspoň **3 dny** před začátkem směny, pokud se nedohodnete jinak. (§ 74 zákoníku práce)',
                },
                { kind: 'h2', text: 'Jak rozvrh oznámit' },
                {
                    kind: 'list',
                    items: [
                        '**Písemně**: vytištěný rozpis na nástěnce, e-mail, nebo aplikace, kde lidé rozpis vidí. Ústní domluva nestačí.',
                        '**Prokazatelně**: při sporu se hodí vědět, kdo a kdy rozpis viděl. Fotka nástěnky s datem nebo záznam v aplikaci.',
                        '**Pro celé období**: rozvrh na měsíc dopředu je pro obě strany klidnější než týden po týdnu.',
                    ],
                },
                { kind: 'h2', text: 'Když se plán změní' },
                {
                    kind: 'p',
                    text: 'Změnu rozvrhu je potřeba oznámit ve stejné lhůtě jako původní rozvrh, pokud se se zaměstnancem nedohodnete jinak. V praxi se směny mění pořád: někdo onemocní, jiný potřebuje volno. Tady pomáhá:',
                },
                {
                    kind: 'list',
                    items: [
                        '**Výměna směn mezi kolegy** se souhlasem vedoucího. Je to dohoda, takže lhůta neplatí.',
                        '**Volné směny**, o které se lidé sami přihlásí.',
                        '**Jedna aktuální verze** rozpisu. Pět verzí tabulky v chatu je nejčastější zdroj omylů.',
                    ],
                },
                { kind: 'h2', text: 'Rozvrh a odpočinek' },
                {
                    kind: 'p',
                    text: 'Při sestavování rozvrhu hlídejte i odpočinek: aspoň 11 hodin mezi směnami a 35 hodin v týdnu, směna nejvýš 12 hodin. Podrobně v průvodci [Přestávky a odpočinek](/docs/breaks-and-rest). Kolik hodin připadá na který měsíc, najdete v přehledu [Svátky a fond pracovní doby](/docs/holidays).',
                },
                { kind: 'h2', text: 'Jak to dělá Shiftella' },
                {
                    kind: 'p',
                    text: 'V Shiftelle naplánujete celý měsíc a rozpis jedním tlačítkem zveřejníte. Každý ho hned vidí v telefonu, dostane upozornění a aplikace si zapíše, kdo rozpis otevřel. Změny po zveřejnění dostanou dotčení lidé jako upozornění. Výměny směn a volné směny řeší tým sám, vedoucí jen schválí.',
                },
                { kind: 'note', text: 'Text je obecný přehled a nenahrazuje právní poradu.' },
            ],
            faq: [
                {
                    q: 'Jak dlouho předem musí zaměstnanec dostat rozpis směn?',
                    a: 'Písemně aspoň 2 týdny před začátkem období, u konta pracovní doby aspoň 1 týden, pokud se se zaměstnancem nedohodnete jinak.',
                },
                {
                    q: 'Platí lhůta i pro brigádníky na DPP?',
                    a: 'Ano, pro dohody o provedení práce a o pracovní činnosti platí od roku 2024 lhůta aspoň 3 dny před začátkem směny, pokud se nedohodnete jinak.',
                },
            ],
        },
        en: {
            title: 'Rota in advance',
            headline: 'Rota in advance: when employees must get it',
            eyebrow: 'Czech Labour Code guide',
            lead: 'Sending next week’s rota to the group chat on Sunday evening is common in Czechia, but the law asks for more. Here is how far in advance people must have their rota, and how to manage it without stress.',
            summary: 'Employees must get their working-time schedule in writing at least 2 weeks ahead, 1 week with a working-time account, and 3 days on DPP and DPČ.',
            stats: [
                { value: '2 weeks', label: 'employees on a regular employment contract' },
                { value: '1 week', label: 'with a working-time account' },
                { value: '3 days', label: 'people on DPP and DPČ' },
            ],
            blocks: [
                { kind: 'h2', text: 'What the law says' },
                {
                    kind: 'p',
                    text: 'The employer must **set the working-time schedule in writing** and inform employees of it **no later than 2 weeks before the start** of the period the schedule covers. With a **working-time account** (konto pracovní doby), 1 week is enough. If you agree otherwise with the employee, the notice period can be different. (§ 84 of the Czech Labour Code)',
                },
                {
                    kind: 'p',
                    text: 'For people on **DPP (agreement to complete a job — a Czech short-term contract) and DPČ (agreement to perform work)**, since 2024 the notice period is at least **3 days** before the shift starts, unless you agree otherwise. (§ 74 of the Czech Labour Code)',
                },
                { kind: 'h2', text: 'How to announce the rota' },
                {
                    kind: 'list',
                    items: [
                        '**In writing**: a printed rota on the noticeboard, an email, or an app where people see the rota. A verbal agreement is not enough.',
                        '**Provably**: in a dispute it helps to know who saw the rota and when. A dated photo of the noticeboard or a record in the app.',
                        '**For the whole period**: a rota a month ahead is calmer for both sides than week by week.',
                    ],
                },
                { kind: 'h2', text: 'When the plan changes' },
                {
                    kind: 'p',
                    text: 'A change to the schedule must be announced with the same notice as the original schedule, unless you agree otherwise with the employee. In practice shifts change all the time: someone falls ill, someone else needs time off. What helps:',
                },
                {
                    kind: 'list',
                    items: [
                        '**Shift swaps between colleagues** with the manager’s approval. It is an agreement, so the notice period does not apply.',
                        '**Open shifts** that people sign up for themselves.',
                        '**One current version** of the rota. Five versions of a spreadsheet in the chat are the most common source of mistakes.',
                    ],
                },
                { kind: 'h2', text: 'The rota and rest' },
                {
                    kind: 'p',
                    text: 'When you build the rota, watch the rest periods too: at least 11 hours between shifts and 35 hours in a week, and a shift of at most 12 hours. More detail in the guide [Breaks and rest](/docs/breaks-and-rest). How many working hours fall into each month is in the overview [Public holidays and monthly working hours](/docs/holidays).',
                },
                { kind: 'h2', text: 'How Shiftella does it' },
                {
                    kind: 'p',
                    text: 'In Shiftella you plan a whole month and publish the rota with one button. Everyone sees it on their phone straight away and gets a notification, and the app records who opened the rota. Changes after publishing reach the people affected as notifications. The team handles shift swaps and open shifts itself; the manager just approves.',
                },
                { kind: 'note', text: 'This text is a general overview and is not legal advice.' },
            ],
            faq: [
                {
                    q: 'How far in advance must an employee get the rota?',
                    a: 'In writing, at least 2 weeks before the start of the period, or at least 1 week with a working-time account, unless you agree otherwise with the employee.',
                },
                {
                    q: 'Does the notice period also apply to casual workers on DPP?',
                    a: 'Yes. For agreements to complete a job (DPP) and agreements to perform work (DPČ), since 2024 the notice period is at least 3 days before the shift starts, unless you agree otherwise.',
                },
            ],
        },
        sk: {
            title: 'Rozvrh zmien vopred',
            headline: 'Rozvrh zmien vopred: kedy ho musia zamestnanci dostať',
            eyebrow: 'Sprievodca českým Zákonníkom práce',
            lead: 'Rozpis zmien na budúci týždeň poslaný v nedeľu večer do chatu je v Česku bežný, ale zákon chce viac. Tu je, koľko času vopred musia ľudia rozvrh mať a ako to zvládnuť bez stresu.',
            summary: 'Rozvrh pracovného času musia zamestnanci dostať písomne aspoň 2 týždne vopred, pri konte pracovného času 1 týždeň a pri DPP a DPČ 3 dni.',
            stats: [
                { value: '2 týždne', label: 'zamestnanci v pracovnom pomere' },
                { value: '1 týždeň', label: 'pri konte pracovného času' },
                { value: '3 dni', label: 'ľudia na DPP a DPČ' },
            ],
            blocks: [
                { kind: 'h2', text: 'Čo hovorí zákon' },
                {
                    kind: 'p',
                    text: 'Zamestnávateľ musí rozvrh pracovného času **určiť písomne** a oboznámiť s ním zamestnancov **najneskôr 2 týždne pred začiatkom** obdobia, na ktoré je rozvrh pracovného času zostavený. Pri **konte pracovného času** stačí 1 týždeň. Ak sa so zamestnancom dohodnete, môže byť lehota iná. (§ 84 českého Zákonníka práce)',
                },
                {
                    kind: 'p',
                    text: 'Pre ľudí na **DPP (dohoda o provedení práce) a DPČ (dohoda o pracovní činnosti)**, teda na české dohody mimo pracovného pomeru, platí od roku 2024 lehota aspoň **3 dni** pred začiatkom zmeny, ak sa nedohodnete inak. (§ 74 českého Zákonníka práce)',
                },
                { kind: 'h2', text: 'Ako rozvrh oznámiť' },
                {
                    kind: 'list',
                    items: [
                        '**Písomne**: vytlačený rozpis na nástenke, e-mail alebo aplikácia, kde ľudia rozpis vidia. Ústna dohoda nestačí.',
                        '**Preukázateľne**: pri spore sa hodí vedieť, kto a kedy rozpis videl. Fotka nástenky s dátumom alebo záznam v aplikácii.',
                        '**Na celé obdobie**: rozvrh na mesiac dopredu je pre obe strany pokojnejší ako týždeň po týždni.',
                    ],
                },
                { kind: 'h2', text: 'Keď sa plán zmení' },
                {
                    kind: 'p',
                    text: 'Zmenu rozvrhu treba oznámiť v rovnakej lehote ako pôvodný rozvrh, ak sa so zamestnancom nedohodnete inak. V praxi sa rozpis mení neustále: niekto ochorie, iný potrebuje voľno. Tu pomáha:',
                },
                {
                    kind: 'list',
                    items: [
                        '**Výmena zmien medzi kolegami** so súhlasom vedúceho. Je to dohoda, takže lehota neplatí.',
                        '**Voľné zmeny**, na ktoré sa ľudia sami prihlásia.',
                        '**Jedna aktuálna verzia** rozpisu. Päť verzií tabuľky v chate je najčastejší zdroj omylov.',
                    ],
                },
                { kind: 'h2', text: 'Rozvrh a odpočinok' },
                {
                    kind: 'p',
                    text: 'Pri zostavovaní rozvrhu strážte aj odpočinok: aspoň 11 hodín medzi zmenami a 35 hodín v týždni, zmena najviac 12 hodín. Podrobne v sprievodcovi [Prestávky a odpočinok](/docs/breaks-and-rest). Koľko hodín pripadá na ktorý mesiac, nájdete v prehľade [Sviatky a fond pracovného času](/docs/holidays).',
                },
                { kind: 'h2', text: 'Ako to robí Shiftella' },
                {
                    kind: 'p',
                    text: 'V Shiftelle naplánujete celý mesiac a rozpis jedným tlačidlom zverejníte. Každý ho hneď vidí v telefóne, dostane upozornenie a aplikácia si zapíše, kto rozpis otvoril. Zmeny po zverejnení dostanú dotknutí ľudia ako upozornenie. Výmeny zmien a voľné zmeny rieši tím sám, vedúci len schváli.',
                },
                { kind: 'note', text: 'Text je všeobecný prehľad a nenahrádza právnu poradu.' },
            ],
            faq: [
                {
                    q: 'Ako dlho vopred musí zamestnanec dostať rozpis zmien?',
                    a: 'Písomne aspoň 2 týždne pred začiatkom obdobia, pri konte pracovného času aspoň 1 týždeň, ak sa so zamestnancom nedohodnete inak.',
                },
                {
                    q: 'Platí lehota aj pre brigádnikov na DPP?',
                    a: 'Áno, pre dohody o provedení práce (DPP) a o pracovní činnosti (DPČ) platí od roku 2024 lehota aspoň 3 dni pred začiatkom zmeny, ak sa nedohodnete inak.',
                },
            ],
        },
        uk: {
            title: 'Графік змін заздалегідь',
            headline: 'Графік змін заздалегідь: коли працівники мають його отримати',
            eyebrow: 'Путівник по Трудовому кодексу ЧР',
            lead: 'Надіслати графік змін на наступний тиждень у чат у неділю ввечері — у Чехії звична справа, але закон вимагає більшого. Ось за скільки часу люди мають отримати графік і як упоратися з цим без стресу.',
            summary: 'Графік робочого часу працівники мають отримати письмово щонайменше за 2 тижні, при рахунку робочого часу — за 1 тиждень, а на DPP і DPČ — за 3 дні.',
            stats: [
                { value: '2 тижні', label: 'працівники в трудових відносинах' },
                { value: '1 тиждень', label: 'при рахунку робочого часу' },
                { value: '3 дні', label: 'люди на DPP і DPČ' },
            ],
            blocks: [
                { kind: 'h2', text: 'Що каже закон' },
                {
                    kind: 'p',
                    text: 'Роботодавець повинен **визначити графік робочого часу письмово** й ознайомити з ним працівників **не пізніше ніж за 2 тижні до початку** періоду, на який графік складено. При **рахунку робочого часу** (konto pracovní doby) достатньо 1 тижня. Якщо ви домовитеся з працівником, строк може бути іншим. (§ 84 Трудового кодексу ЧР, чеською zákoník práce)',
                },
                {
                    kind: 'p',
                    text: 'Для людей, які працюють за **DPP (dohoda o provedení práce — договір про виконання роботи) чи DPČ (dohoda o pracovní činnosti)**, з 2024 року діє строк щонайменше **3 дні** до початку зміни, якщо ви не домовилися інакше. (§ 74 Трудового кодексу ЧР)',
                },
                { kind: 'h2', text: 'Як оголосити графік' },
                {
                    kind: 'list',
                    items: [
                        '**Письмово**: роздрукований графік на дошці оголошень, електронний лист або застосунок, де люди бачать графік. Усної домовленості недостатньо.',
                        '**З доказами**: у разі спору корисно знати, хто й коли бачив графік. Фото дошки з датою або запис у застосунку.',
                        '**На весь період**: графік на місяць наперед спокійніший для обох сторін, ніж тиждень за тижнем.',
                    ],
                },
                { kind: 'h2', text: 'Коли план змінюється' },
                {
                    kind: 'p',
                    text: 'Про зміну графіка треба повідомити в той самий строк, що й про початковий графік, якщо ви не домовилися з працівником інакше. На практиці зміни переставляють постійно: хтось захворів, комусь потрібен вихідний. Тут допомагають:',
                },
                {
                    kind: 'list',
                    items: [
                        '**Обмін змінами між колегами** за згодою керівника. Це домовленість, тож строк не діє.',
                        '**Відкриті зміни**, на які люди записуються самі.',
                        '**Одна актуальна версія** графіка. П’ять версій таблиці в чаті — найчастіше джерело помилок.',
                    ],
                },
                { kind: 'h2', text: 'Графік і відпочинок' },
                {
                    kind: 'p',
                    text: 'Складаючи графік, стежте й за відпочинком: щонайменше 11 годин між змінами й 35 годин на тиждень, зміна — щонайбільше 12 годин. Докладніше — у путівнику [Перерви та відпочинок](/docs/breaks-and-rest). Скільки годин припадає на кожен місяць, дивіться в огляді [Свята та фонд робочого часу](/docs/holidays).',
                },
                { kind: 'h2', text: 'Як це робить Shiftella' },
                {
                    kind: 'p',
                    text: 'У Shiftella ви плануєте цілий місяць і публікуєте графік однією кнопкою. Кожен одразу бачить його в телефоні й отримує сповіщення, а застосунок записує, хто відкрив графік. Про зміни після публікації причетні люди дізнаються зі сповіщень. Обміни змінами й відкриті зміни команда вирішує сама, керівник лише схвалює.',
                },
                { kind: 'note', text: 'Текст — загальний огляд і не замінює юридичної консультації.' },
            ],
            faq: [
                {
                    q: 'За скільки часу працівник має отримати графік змін?',
                    a: 'Письмово щонайменше за 2 тижні до початку періоду, при рахунку робочого часу — щонайменше за 1 тиждень, якщо ви не домовилися з працівником інакше.',
                },
                {
                    q: 'Чи діє строк і для тих, хто підпрацьовує на DPP?',
                    a: 'Так, для договорів DPP (dohoda o provedení práce) і DPČ (dohoda o pracovní činnosti) з 2024 року діє строк щонайменше 3 дні до початку зміни, якщо ви не домовилися інакше.',
                },
            ],
        },
    },
};

/* ------------------------------------------------------------------------ */
/* Excel, nebo aplikace?                                                    */
/* ------------------------------------------------------------------------ */

const excelOrApp: Guide = {
    id: 'excel-or-app',
    czechPage: '/pruvodce/excel-nebo-aplikace.html',
    content: {
        cs: {
            title: 'Excel, nebo aplikace?',
            headline: 'Rozpis směn v Excelu, nebo v aplikaci?',
            eyebrow: 'Srovnání',
            lead: 'Většina malých týmů začíná tabulkou a je to v pořádku. Tady je poctivé srovnání: kdy Excel stačí, kdy začne zlobit a co od aplikace na směny čekat.',
            summary: 'Kdy na rozpis směn stačí Excel a kdy se vyplatí aplikace. Poctivé srovnání pro kavárny, obchody a ordinace s 5 až 50 lidmi.',
            blocks: [
                {
                    kind: 'table',
                    caption: 'Srovnání Excelu a aplikace na směny',
                    head: ['', 'Excel / Google Tabulky', 'Aplikace na směny'],
                    rows: [
                        ['Cena', 'Obvykle už ho máte', 'Měsíční předplatné'],
                        ['Začátek', 'Hned', 'Pozvat lidi, nastavit směny'],
                        ['Aktuální verze', 'Ta, kterou kdo naposledy poslal', 'Jedna, v telefonu každého'],
                        ['Změny a výměny', 'Telefonáty a chat', 'Žádost, schválení, upozornění'],
                        ['Zákoník práce', 'Hlídáte sami', 'Upozornění na odpočinek a limity DPP/DPČ'],
                        ['Docházka', 'Zvlášť', 'Příchod a odchod u směny'],
                        ['Podklady pro mzdy', 'Ruční přepisování', 'Export hodin, přesčasů a absencí'],
                    ],
                },
                { kind: 'h2', text: 'Kdy Excel stačí' },
                {
                    kind: 'list',
                    items: [
                        'Jste do 5 lidí a směny se skoro nemění.',
                        'Rozpis dělá jeden člověk a všichni ho vidí na nástěnce.',
                        'Nemáte brigádníky na dohody, u kterých se hlídají limity hodin.',
                        'Docházku a mzdy řešíte jinde a stačí vám přehled, kdo kdy jde.',
                    ],
                },
                {
                    kind: 'p',
                    text: 'Pro takový tým je tabulka nejlevnější řešení. Můžete začít s naší [šablonou rozpisu směn](/docs/rota-template), která sama sečte hodiny a směny.',
                },
                { kind: 'h2', text: 'Kdy začne Excel zlobit' },
                {
                    kind: 'list',
                    items: [
                        '**Víc verzí**: rozpis se pošle do chatu, pak se opraví, pošle znovu a někdo přijde podle staré verze.',
                        '**Výměny a volno**: každá změna je několik zpráv a telefonátů a vedoucí je musí ručně přepsat.',
                        '**Zákoník práce**: tabulka neukáže, že mezi zavírací a ranní směnou je jen 8 hodin nebo že brigádník přetáhne 300 hodin na DPP.',
                        '**Konec měsíce**: z rozpisu a docházky se ručně skládají podklady pro mzdovou účetní. Hodiny, přesčasy, svátky, dovolená.',
                        '**Víc provozoven**: každá má svou tabulku a nikdo nemá celkový přehled.',
                    ],
                },
                { kind: 'h2', text: 'Co čekat od aplikace na směny' },
                {
                    kind: 'p',
                    text: 'Dobrá aplikace by měla umět hlavně tohle: rozpis na měsíc, který lidé vidí v telefonu; žádosti o volno a výměny směn se schválením; upozornění na porušení odpočinku a limitů dohod; docházku navázanou na směny; a export podkladů pro mzdy. U českých týmů navíc češtinu a znalost českých pravidel: svátky, náhradní volno, DPP a DPČ.',
                },
                {
                    kind: 'p',
                    text: 'Pozor na aplikace, které umí jen kalendář. Pokud nehlídají pravidla zákoníku práce a neumí podklady pro mzdy, ušetří vám méně času, než slibují.',
                },
                { kind: 'h2', text: 'Shiftella' },
                {
                    kind: 'p',
                    text: 'Shiftellu jsme postavili přesně pro malé týmy v Česku: kavárny, obchody, ordinace a provozy s 5 až 50 lidmi. Rozpis směn na měsíc, docházka, žádosti o volno a výměny, upozornění podle zákoníku práce a podklady pro mzdy. Česky, slovensky, ukrajinsky a anglicky, na webu, v Androidu a v Telegramu. Během bety je zdarma. Vyzkoušet ji můžete i bez registrace v [demu](/demo/index.html).',
                },
            ],
            faq: [
                {
                    q: 'Stačí na rozpis směn Excel?',
                    a: 'Pro malý tým do 5 lidí, kde se směny skoro nemění, ano. S víc lidmi, brigádníky na dohody a častými změnami začne tabulka zlobit: víc verzí, ruční přepisování a nikdo nehlídá zákoník práce.',
                },
            ],
        },
        en: {
            title: 'Excel or an app?',
            headline: 'Shift rota in Excel or in an app?',
            eyebrow: 'Comparison',
            lead: 'Most small teams start with a spreadsheet, and that’s fine. Here is an honest comparison: when Excel is enough, when it starts causing trouble, and what to expect from a shift app.',
            summary: 'When Excel is enough for a shift rota and when an app pays off. An honest comparison for cafés, shops and clinics with 5 to 50 people.',
            blocks: [
                {
                    kind: 'table',
                    caption: 'Excel compared with a shift app',
                    head: ['', 'Excel / Google Sheets', 'Shift app'],
                    rows: [
                        ['Price', 'You usually have it already', 'Monthly subscription'],
                        ['Getting started', 'Right away', 'Invite people, set up shifts'],
                        ['Current version', 'Whichever one someone sent last', 'One, on everyone’s phone'],
                        ['Changes and swaps', 'Phone calls and chat', 'Request, approval, notification'],
                        ['Czech Labour Code', 'You check it yourself', 'Warnings about rest and DPP/DPČ limits'],
                        ['Attendance', 'Separately', 'Clock-in and clock-out at the shift'],
                        ['Payroll data', 'Retyping by hand', 'Export of hours, overtime and absences'],
                    ],
                },
                { kind: 'h2', text: 'When Excel is enough' },
                {
                    kind: 'list',
                    items: [
                        'You have up to 5 people and the shifts hardly change.',
                        'One person makes the rota and everyone sees it on the noticeboard.',
                        'You have no casual workers on agreements whose hour limits need watching, such as DPP (agreement to complete a job — a Czech short-term contract) or DPČ (agreement to perform work).',
                        'You handle attendance and payroll elsewhere and just need an overview of who works when.',
                    ],
                },
                {
                    kind: 'p',
                    text: 'For a team like that, a spreadsheet is the cheapest solution. You can start with our [shift rota template](/docs/rota-template), which adds up hours and shifts for you.',
                },
                { kind: 'h2', text: 'When Excel starts causing trouble' },
                {
                    kind: 'list',
                    items: [
                        '**Multiple versions**: the rota is sent to the chat, then corrected and sent again, and someone turns up according to the old version.',
                        '**Swaps and time off**: every change means several messages and phone calls, and the manager has to copy them over by hand.',
                        '**Labour Code**: a spreadsheet won’t show you that there are only 8 hours between a closing and an opening shift, or that a casual worker goes over 300 hours on a DPP.',
                        '**End of the month**: payroll data for the accountant is pieced together by hand from the rota and attendance. Hours, overtime, public holidays, annual leave.',
                        '**Several locations**: each has its own spreadsheet and nobody has the full picture.',
                    ],
                },
                { kind: 'h2', text: 'What to expect from a shift app' },
                {
                    kind: 'p',
                    text: 'A good app should above all do this: a monthly rota that people see on their phones; time-off requests and shift swaps with approval; warnings about breaches of rest rules and agreement limits; attendance linked to shifts; and an export of payroll data. For Czech teams, also Czech language and knowledge of Czech rules: public holidays, time off in lieu (náhradní volno), DPP and DPČ.',
                },
                {
                    kind: 'p',
                    text: 'Watch out for apps that are only a calendar. If they don’t check the Labour Code rules and can’t produce payroll data, they will save you less time than they promise.',
                },
                { kind: 'h2', text: 'Shiftella' },
                {
                    kind: 'p',
                    text: 'We built Shiftella exactly for small teams in Czechia: cafés, shops, clinics and businesses with 5 to 50 people. A monthly shift rota, attendance, time-off requests and swaps, warnings based on the Labour Code, and payroll data. In Czech, Slovak, Ukrainian and English, on the web, on Android and in Telegram. It is free during the beta. You can try it without signing up in the [demo](/demo/index.html).',
                },
            ],
            faq: [
                {
                    q: 'Is Excel enough for a shift rota?',
                    a: 'For a small team of up to 5 people whose shifts hardly change, yes. With more people, casual workers on agreements and frequent changes, the spreadsheet starts causing trouble: multiple versions, retyping by hand and nobody checking the Labour Code.',
                },
            ],
        },
        sk: {
            title: 'Excel, alebo aplikácia?',
            headline: 'Rozpis zmien v Exceli, alebo v aplikácii?',
            eyebrow: 'Porovnanie',
            lead: 'Väčšina malých tímov začína tabuľkou a je to v poriadku. Tu je poctivé porovnanie: kedy Excel stačí, kedy začne robiť problémy a čo od aplikácie na zmeny čakať.',
            summary: 'Kedy na rozpis zmien stačí Excel a kedy sa oplatí aplikácia. Poctivé porovnanie pre kaviarne, obchody a ambulancie s 5 až 50 ľuďmi.',
            blocks: [
                {
                    kind: 'table',
                    caption: 'Porovnanie Excelu a aplikácie na zmeny',
                    head: ['', 'Excel / Google Tabuľky', 'Aplikácia na zmeny'],
                    rows: [
                        ['Cena', 'Zvyčajne ho už máte', 'Mesačné predplatné'],
                        ['Začiatok', 'Hneď', 'Pozvať ľudí, nastaviť zmeny'],
                        ['Aktuálna verzia', 'Tá, ktorú niekto naposledy poslal', 'Jedna, v telefóne každého'],
                        ['Zmeny a výmeny', 'Telefonáty a chat', 'Žiadosť, schválenie, upozornenie'],
                        ['Český Zákonník práce', 'Strážite sami', 'Upozornenia na odpočinok a limity DPP/DPČ'],
                        ['Dochádzka', 'Zvlášť', 'Príchod a odchod pri zmene'],
                        ['Podklady pre mzdy', 'Ručné prepisovanie', 'Export hodín, nadčasov a absencií'],
                    ],
                },
                { kind: 'h2', text: 'Kedy Excel stačí' },
                {
                    kind: 'list',
                    items: [
                        'Ste do 5 ľudí a zmeny sa takmer nemenia.',
                        'Rozpis robí jeden človek a všetci ho vidia na nástenke.',
                        'Nemáte brigádnikov na dohody (DPP – dohoda o provedení práce, DPČ – dohoda o pracovní činnosti), pri ktorých sa strážia limity hodín.',
                        'Dochádzku a mzdy riešite inde a stačí vám prehľad, kto kedy ide.',
                    ],
                },
                {
                    kind: 'p',
                    text: 'Pre taký tím je tabuľka najlacnejšie riešenie. Môžete začať s našou [šablónou rozpisu zmien](/docs/rota-template), ktorá sama sčíta hodiny a zmeny.',
                },
                { kind: 'h2', text: 'Kedy začne Excel robiť problémy' },
                {
                    kind: 'list',
                    items: [
                        '**Viac verzií**: rozpis sa pošle do chatu, potom sa opraví, pošle znova a niekto príde podľa starej verzie.',
                        '**Výmeny a voľno**: každá zmena znamená niekoľko správ a telefonátov a vedúci ich musí ručne prepísať.',
                        '**Zákonník práce**: tabuľka neukáže, že medzi zatváracou a rannou zmenou je len 8 hodín alebo že brigádnik prekročí 300 hodín na DPP.',
                        '**Koniec mesiaca**: z rozpisu a dochádzky sa ručne skladajú podklady pre mzdovú účtovníčku. Hodiny, nadčasy, sviatky, dovolenka.',
                        '**Viac prevádzok**: každá má svoju tabuľku a nikto nemá celkový prehľad.',
                    ],
                },
                { kind: 'h2', text: 'Čo čakať od aplikácie na zmeny' },
                {
                    kind: 'p',
                    text: 'Dobrá aplikácia by mala zvládať hlavne toto: rozpis na mesiac, ktorý ľudia vidia v telefóne; žiadosti o voľno a výmeny zmien so schválením; upozornenia na porušenie odpočinku a limitov dohôd; dochádzku naviazanú na zmeny; a export podkladov pre mzdy. Pri českých tímoch navyše češtinu a znalosť českých pravidiel: sviatky, náhradné voľno, DPP a DPČ.',
                },
                {
                    kind: 'p',
                    text: 'Pozor na aplikácie, ktoré vedia len kalendár. Ak nestrážia pravidlá Zákonníka práce a nevedia pripraviť podklady pre mzdy, ušetria vám menej času, než sľubujú.',
                },
                { kind: 'h2', text: 'Shiftella' },
                {
                    kind: 'p',
                    text: 'Shiftellu sme postavili presne pre malé tímy v Česku: kaviarne, obchody, ambulancie a prevádzky s 5 až 50 ľuďmi. Rozpis zmien na mesiac, dochádzka, žiadosti o voľno a výmeny, upozornenia podľa českého Zákonníka práce a podklady pre mzdy. Po česky, slovensky, ukrajinsky a anglicky, na webe, v Androide a v Telegrame. Počas bety je zadarmo. Vyskúšať ju môžete aj bez registrácie v [deme](/demo/index.html).',
                },
            ],
            faq: [
                {
                    q: 'Stačí na rozpis zmien Excel?',
                    a: 'Pre malý tím do 5 ľudí, kde sa zmeny takmer nemenia, áno. S viacerými ľuďmi, brigádnikmi na dohody a častými zmenami začne tabuľka robiť problémy: viac verzií, ručné prepisovanie a nikto nestráži Zákonník práce.',
                },
            ],
        },
        uk: {
            title: 'Excel чи застосунок?',
            headline: 'Графік змін в Excel чи в застосунку?',
            eyebrow: 'Порівняння',
            lead: 'Більшість малих команд починає з таблиці, і це нормально. Ось чесне порівняння: коли Excel достатньо, коли з ним починаються проблеми і чого чекати від застосунку для змін.',
            summary: 'Коли для графіка змін вистачить Excel, а коли варто взяти застосунок. Чесне порівняння для кав’ярень, магазинів і клінік, де працює від 5 до 50 людей.',
            blocks: [
                {
                    kind: 'table',
                    caption: 'Порівняння Excel і застосунку для змін',
                    head: ['', 'Excel / Google Таблиці', 'Застосунок для змін'],
                    rows: [
                        ['Ціна', 'Зазвичай він у вас уже є', 'Щомісячна підписка'],
                        ['Початок', 'Одразу', 'Запросити людей, налаштувати зміни'],
                        ['Актуальна версія', 'Та, яку хтось надіслав останньою', 'Одна, у телефоні кожного'],
                        ['Зміни та обміни', 'Дзвінки й чат', 'Запит, схвалення, сповіщення'],
                        ['Трудовий кодекс ЧР (zákoník práce)', 'Стежите самі', 'Попередження про відпочинок і ліміти DPP/DPČ'],
                        ['Облік робочого часу', 'Окремо', 'Відмітка приходу й відходу на зміні'],
                        ['Дані для зарплати', 'Ручне переписування', 'Експорт годин, понаднормових і відсутностей'],
                    ],
                },
                { kind: 'h2', text: 'Коли Excel достатньо' },
                {
                    kind: 'list',
                    items: [
                        'У вас до 5 людей, і графік майже не змінюється.',
                        'Графік складає одна людина, і всі бачать його на дошці оголошень.',
                        'У вас немає працівників на підробітку за договорами DPP (dohoda o provedení práce — договір про виконання роботи) чи DPČ (dohoda o pracovní činnosti), для яких треба стежити за лімітами годин.',
                        'Облік робочого часу й зарплату ви ведете деінде, і вам достатньо бачити, хто коли працює.',
                    ],
                },
                {
                    kind: 'p',
                    text: 'Для такої команди таблиця — найдешевше рішення. Можна почати з нашого [шаблону графіка змін](/docs/rota-template), який сам підсумовує години й зміни.',
                },
                { kind: 'h2', text: 'Коли з Excel починаються проблеми' },
                {
                    kind: 'list',
                    items: [
                        '**Кілька версій**: графік надсилають у чат, потім виправляють, надсилають знову, і хтось приходить за старою версією.',
                        '**Обміни та вихідні**: кожна зміна — це кілька повідомлень і дзвінків, а керівник має все вручну переписати.',
                        '**Трудовий кодекс**: таблиця не покаже, що між зміною до закриття й ранковою зміною лише 8 годин або що працівник на підробітку перевищить 300 годин на DPP.',
                        '**Кінець місяця**: дані для бухгалтера із зарплати вручну складають із графіка та обліку часу. Години, понаднормові, свята, відпустки.',
                        '**Кілька закладів**: у кожного своя таблиця, і ніхто не бачить загальної картини.',
                    ],
                },
                { kind: 'h2', text: 'Чого чекати від застосунку для змін' },
                {
                    kind: 'p',
                    text: 'Хороший застосунок має вміти насамперед ось що: графік на місяць, який люди бачать у телефоні; запити на вихідні та обміни змінами зі схваленням; попередження про порушення відпочинку й лімітів договорів; облік часу, прив’язаний до змін; і експорт даних для зарплати. Для чеських команд — ще й чеську мову та знання чеських правил: свята, відгул (náhradní volno), DPP і DPČ.',
                },
                {
                    kind: 'p',
                    text: 'Обережно із застосунками, які вміють лише календар. Якщо вони не стежать за правилами Трудового кодексу й не готують даних для зарплати, то заощадять вам менше часу, ніж обіцяють.',
                },
                { kind: 'h2', text: 'Shiftella' },
                {
                    kind: 'p',
                    text: 'Ми створили Shiftella саме для малих команд у Чехії: кав’ярень, магазинів, клінік і закладів, де працює від 5 до 50 людей. Графік змін на місяць, облік робочого часу, запити на вихідні та обміни, попередження за Трудовим кодексом і дані для зарплати. Чеською, словацькою, українською та англійською, у вебі, на Android і в Telegram. Під час бети — безкоштовно. Спробувати можна й без реєстрації в [демо](/demo/index.html).',
                },
            ],
            faq: [
                {
                    q: 'Чи вистачить Excel для графіка змін?',
                    a: 'Для малої команди до 5 людей, де графік майже не змінюється, так. Коли людей більше, є працівники на підробітку за договорами й часті зміни, з таблицею починаються проблеми: кілька версій, ручне переписування, і ніхто не стежить за Трудовим кодексом.',
                },
            ],
        },
    },
};

export const GUIDES: readonly Guide[] = [breaksAndRest, rotaInAdvance, excelOrApp];
