import type { Language } from '@shared/i18n/translations';

/**
 * --- DOCS: PAGE COPY (all four languages) ---
 * Everything the public docs page (/docs) says itself: the page frame, the three
 * free tools (DPP calculator, holidays & working-time fund, rota template) and
 * the holiday names. The app's how-to articles come from the help centre
 * (src/features/help/articles), the guides from ./guides — both already carry
 * all four languages. `Record<Language, …>` makes a missing translation a
 * compile error. Placeholders: {name}, filled by `fill()`.
 *
 * Figures (300 h, 12 000 Kč, minimum wage …) are NOT typed here: they come from
 * src/seo/law.ts, the single place to refresh each year.
 */

export interface ToolCopy {
    title: string;
    eyebrow: string;
    summary: string;
    lead: string;
}

export interface DocsCopy {
    metaTitle: string;
    metaDescription: string;
    eyebrow: string;
    title: string;
    sub: string;
    search: string;
    /** {q} */
    noResults: string;
    demoCta: string;
    demoNote: string;
    nav: { overview: string; contents: string; tools: string; guides: string; app: string };
    sections: Record<'tools' | 'guides' | 'app', { title: string; sub: string }>;
    kind: Record<'tool' | 'guide' | 'article', string>;
    /** {screen} — the app screen the article is about. */
    tryTitle: string;
    tryText: string;
    tryTextNoScreen: string;
    tryButton: string;
    /** The live demo panel inside an article. */
    liveTitle: string;
    liveStart: string;
    liveRestart: string;
    liveFullScreen: string;
    liveLoading: string;
    liveBlocked: string;
    liveFrameTitle: string;
    tipLabel: string;
    moreInTopic: string;
    czechPage: string;
    prev: string;
    next: string;
    faq: string;
    lawNote: string;
    cta: { title: string; sub: string; button: string };
    dpp: ToolCopy & {
        year: string;
        worked: string;
        from: string;
        perWeek: string;
        rate: string;
        privacy: string;
        result: string;
        limitTitle: string;
        remaining: string;
        planned: string;
        limitOn: string;
        notThisYear: string;
        insuranceTitle: string;
        monthly: string;
        threshold: string;
        maxUnder: string;
        /** {h} */
        overLimit: string;
        withinLimit: string;
        /** {pay} {threshold} */
        insured: string;
        notInsured: string;
        /** {min} {year} */
        belowMin: string;
        rulesTitle: string;
        /** {hours} {t2026} {t2027} {m2026} {m2027} */
        rules: string[];
        howTitle: string;
        how: string[];
    };
    holidays: ToolCopy & {
        /** {year} */
        holidaysTitle: string;
        date: string;
        name: string;
        shops: string;
        shopsState: Record<'open' | 'closed' | 'afternoon', string>;
        weekend: string;
        fundTitle: string;
        fundText: string;
        month: string;
        workdays: string;
        /** {n} */
        holidaysOnWeekdays: string;
        fund40: string;
        fund40paid: string;
        fund375: string;
        total: string;
        workTitle: string;
        work: string[];
        calcHours: string;
        calcRate: string;
        calcTimeOff: string;
        calcOr: string;
        calcNote: string;
        /** Czech name (law.ts) → name in this language. */
        names: Record<string, string>;
    };
    template: ToolCopy & {
        download: string;
        /** {size} */
        fileNote: string;
        otherLanguages: string;
        featuresTitle: string;
        features: string[];
        previewCaption: string;
        preview: { name: string; contract: string; hours: string; onShift: string };
        stepsTitle: string;
        steps: string[];
        watchTitle: string;
        watch: string[];
    };
}

const CS: DocsCopy = {
    metaTitle: 'Dokumentace Shiftelly: funkce, průvodci a nástroje',
    metaDescription:
        'Kalkulačka DPP, svátky a fond pracovní doby, šablona rozpisu směn, průvodci zákoníkem práce a nápověda k aplikaci Shiftella s živým demem. Zdarma, česky, slovensky, anglicky i ukrajinsky.',
    eyebrow: 'Dokumentace',
    title: 'Dokumentace Shiftelly',
    sub: 'Návod ke každé funkci aplikace, který si hned vyzkoušíte v živém demu. K tomu průvodci zákoníkem práce a nástroje zdarma pro plánování směn.',
    search: 'Hledat v dokumentaci',
    noResults: 'Na „{q}“ nic nenašlo. Zkuste jiné slovo.',
    demoCta: 'Otevřít živé demo',
    demoNote: 'Ukázková kavárna bez registrace, nic se neukládá.',
    nav: { overview: 'Přehled', contents: 'Obsah', tools: 'Nástroje zdarma', guides: 'Průvodci', app: 'Funkce aplikace' },
    sections: {
        tools: { title: 'Nástroje zdarma', sub: 'Kalkulačky a šablona, které spočítají to, co při plánování potřebujete. Bez registrace.' },
        guides: { title: 'Průvodci zákoníkem práce', sub: 'Pravidla pro rozpis směn srozumitelně a bez paragrafové mlhy.' },
        app: { title: 'Funkce aplikace', sub: 'Co která funkce umí a jak ji použít, krok za krokem. U každého návodu tlačítko, které otevře živé demo přímo na dané obrazovce.' },
    },
    kind: { tool: 'Nástroj', guide: 'Průvodce', article: 'Funkce' },
    tryTitle: 'Vyzkoušejte si to',
    tryText: 'Ukázková kavárna rovnou na obrazovce {screen}. Klikejte podle kroků návodu, nic se neukládá.',
    tryTextNoScreen: 'Ukázková kavárna v aplikaci. Klikejte podle kroků návodu, nic se neukládá.',
    tryButton: 'Vyzkoušet v demu',
    liveTitle: 'Živé demo',
    liveStart: 'Spustit demo tady',
    liveRestart: 'Znovu',
    liveFullScreen: 'Celá obrazovka',
    liveLoading: 'Demo se načítá…',
    liveBlocked: 'Demo se tady nedá zobrazit. Otevřete ho v nové kartě.',
    liveFrameTitle: 'Živé demo Shiftelly',
    tipLabel: 'Tip',
    moreInTopic: 'Další návody v této části',
    czechPage: 'Samostatná stránka',
    prev: 'Předchozí',
    next: 'Další',
    faq: 'Časté otázky',
    lawNote: 'Platí český zákoník práce, údaje pro roky 2026 a 2027. Orientační přehled, nenahrazuje mzdovou účetní ani právníka.',
    cta: {
        title: 'Rozpis směn, který pravidla hlídá sám',
        sub: 'Shiftella upozorní na krátký odpočinek, limit DPP i práci ve svátek už při plánování.',
        button: 'Začít zdarma',
    },
    dpp: {
        title: 'Kalkulačka DPP',
        eyebrow: 'Dohoda o provedení práce',
        summary: 'Kdy brigádník vyčerpá 300 hodin a jestli se z jeho výdělku platí pojištění.',
        lead: 'Zadejte, kolik hodin má brigádník letos odpracováno a kolik hodin týdně plánujete. Kalkulačka ukáže, kdy narazí na limit 300 hodin a jestli jeho průměrný měsíc dosáhne hranice, od které se platí pojištění.',
        year: 'Rok',
        worked: 'Letos odpracováno (hodin)',
        from: 'Plán od',
        perWeek: 'Hodin týdně',
        rate: 'Odměna za hodinu (Kč)',
        privacy: 'Počítá se u jednoho zaměstnavatele. Nic se nikam neodesílá, výpočet běží ve vašem prohlížeči.',
        result: 'Výsledek',
        limitTitle: 'Limit 300 hodin',
        remaining: 'Zbývá do limitu',
        planned: 'Plán do konce roku',
        limitOn: 'Limit vyčerpá',
        notThisYear: 'letos ne',
        insuranceTitle: 'Pojištění',
        monthly: 'Průměrný měsíc',
        threshold: 'Hranice pojištění',
        maxUnder: 'Nejvíc hodin měsíčně pod hranicí',
        overLimit: 'Plán přesáhne limit 300 hodin o {h}. Zbytek práce je potřeba převést na DPČ nebo pracovní poměr, případně ho rozdělit jinak.',
        withinLimit: 'Plán se do konce roku vejde do limitu 300 hodin u jednoho zaměstnavatele.',
        insured: 'Průměrný měsíc ({pay}) dosáhne hranice {threshold}: z takového měsíce se platí sociální a zdravotní pojištění.',
        notInsured: 'Průměrný měsíc ({pay}) zůstane pod hranicí {threshold}: pojištění se z něj neplatí. Hlídejte jednotlivé měsíce, rozhoduje skutečná výplata.',
        belowMin: 'Odměna je nižší než minimální mzda {min} za hodinu ({year}). Na DPP se minimální mzda vztahuje také.',
        rulesTitle: 'Pravidla DPP v kostce',
        rules: [
            '**{hours} hodin za kalendářní rok** u jednoho zaměstnavatele. Do limitu se sčítají všechny DPP s tímto zaměstnavatelem. (§ 75 zákoníku práce)',
            'Pojištění se platí za měsíc, ve kterém příjem z DPP u jednoho zaměstnavatele dosáhne **{t2026} (2026)** nebo **{t2027} (2027)**, a to z celého příjmu za ten měsíc.',
            'Minimální mzda platí i pro dohody: **{m2026}** za hodinu v roce 2026 a **{m2027}** v roce 2027.',
            'Od října 2023 mají lidé na dohodu nárok na příplatky za práci ve svátek, v noci a o víkendu stejně jako zaměstnanci.',
            'Rozvrh směn musí brigádník dostat písemně aspoň **3 dny předem**, pokud se nedohodnete jinak. (§ 74 odst. 2 zákoníku práce)',
            'Odpočinek a přestávky platí stejně: aspoň 11 hodin mezi směnami, směna nejvýš 12 hodin, po 6 hodinách přestávka. Víc v průvodci [Přestávky a odpočinek](/docs/breaks-and-rest).',
            'Od roku 2024 mají nárok na dovolenou i lidé na dohodu, pokud dohoda trvala aspoň 4 týdny a v roce odpracovali aspoň 80 hodin.',
        ],
        howTitle: 'Jak kalkulačka počítá',
        how: [
            'Zbývající hodiny jsou 300 minus odpracované hodiny. Plán do konce roku je počet hodin týdně krát počet týdnů od zvoleného dne do 31. 12.',
            'Průměrný měsíc je hodiny týdně × odměna × 52 / 12. Rozhoduje ale skutečná výplata v každém měsíci: měsíc se 4 nebo 5 pátky dopadne jinak. Když jste blízko hranice, hlídejte jednotlivé měsíce.',
            'Když plán přesáhne 300 hodin, zbytek nejde odpracovat na další DPP u téhož zaměstnavatele. Možnosti: DPČ (nejvýš 20 hodin týdně v průměru), kratší úvazek, nebo rozdělit směny mezi víc lidí.',
        ],
    },
    holidays: {
        title: 'Svátky a fond pracovní doby',
        eyebrow: 'Pro plánování směn',
        summary: 'Svátky 2026 a 2027, kdy mají obchody zavřeno, pracovní dny po měsících a náhradní volno.',
        lead: 'Všechno, co potřebujete při plánování kolem svátků: kdy svátky jsou, kdy mají velké obchody zavřeno, kolik pracovních dnů má který měsíc a co patří lidem, kteří ve svátek pracují.',
        holidaysTitle: 'Svátky {year}',
        date: 'Datum',
        name: 'Svátek',
        shops: 'Obchody nad 200 m²',
        shopsState: { open: 'otevřeno', closed: 'zavřeno', afternoon: 'od 12:00 zavřeno' },
        weekend: 'víkend',
        fundTitle: 'Fond pracovní doby {year}',
        fundText: 'Pracovní dny a hodiny pro týden pondělí až pátek. Fond jsou hodiny, které se v měsíci skutečně odpracují (svátky v pracovní den se odečtou). „Se svátky“ počítá i svátky v pracovní dny: tolik hodin zaplatíte u měsíční mzdy. Ve směnném provozu se fond počítá podle rozvrhu směn.',
        month: 'Měsíc',
        workdays: 'Pracovní dny',
        holidaysOnWeekdays: 'Svátky v Po–Pá: {n}',
        fund40: '40 h/týden',
        fund40paid: 'Se svátky',
        fund375: '37,5 h/týden',
        total: 'Celkem',
        workTitle: 'Práce ve svátek',
        work: [
            'Kdo pracuje ve svátek, má nárok na **náhradní volno** ve stejném rozsahu a za tu dobu dostává náhradu mzdy. Zaměstnavatel ho musí dát nejpozději do konce třetího měsíce po svátku, nebo v jinak dohodnuté době. (§ 115 zákoníku práce)',
            'Místo náhradního volna se můžete dohodnout na **příplatku** aspoň ve výši průměrného výdělku za každou hodinu odpracovanou ve svátek.',
            'Od října 2023 to platí i pro lidi na DPP a DPČ.',
            'V Shiftelle se hodiny odpracované ve svátek samy připíšou do zůstatku náhradního volna a zůstatek vidí vedoucí i zaměstnanec.',
        ],
        calcHours: 'Odpracováno ve svátek (hodin)',
        calcRate: 'Průměrný hodinový výdělek (Kč)',
        calcTimeOff: 'Náhradní volno',
        calcOr: 'Nebo příplatek nejméně',
        calcNote: 'Kromě toho dostane mzdu za odpracovanou dobu. Další příplatky (noc, víkend) se sčítají.',
        names: {},
    },
    template: {
        title: 'Šablona rozpisu směn',
        eyebrow: 'Excel ke stažení',
        summary: 'Měsíční rozpis lidé × dny se součty hodin a směn. Pro Excel, Google Tabulky i LibreOffice.',
        lead: 'Měsíční rozpis „lidé × dny“, jaký znáte z papíru. Do buněk píšete délku směny, tabulka sečte hodiny a směny každého člověka a ukáže, kolik lidí je který den v práci. Bez registrace, bez maker.',
        download: 'Stáhnout šablonu (.xlsx)',
        fileNote: 'Česká verze, {size}. Otevřete v Excelu, Google Tabulkách, LibreOffice nebo Numbers.',
        otherLanguages: 'Další jazyky:',
        featuresTitle: 'Co šablona umí',
        features: [
            'Dny a dny v týdnu se přepočítají podle data v buňce E1, stačí zadat první den měsíce.',
            'Až 20 lidí, u každého typ smlouvy (HPP, DPP, DPČ).',
            'Součet hodin a počet směn za měsíc u každého člověka.',
            'Počet lidí na směně a hodiny za každý den.',
            'List s návodem a pravidly zákoníku práce, která je dobré hlídat.',
        ],
        previewCaption: 'Náhled prvních čtyř dnů. Šablona má celý měsíc.',
        preview: { name: 'Jméno', contract: 'Smlouva', hours: 'Hodin', onShift: 'Lidí na směně' },
        stepsTitle: 'Jak šablonu použít',
        steps: [
            'Do buňky E1 napište první den měsíce, například 1. 2. 2027.',
            'Do sloupce Jméno napište lidi a do sloupce Smlouva typ jejich úvazku.',
            'Do buňky dne napište délku směny v hodinách: 8, 7,5, 6 … Prázdná buňka znamená volno.',
            'Součty hodin, směn a lidí na směně se počítají samy.',
            'Hotový rozpis pošlete týmu aspoň 2 týdny předem (u DPP a DPČ aspoň 3 dny).',
        ],
        watchTitle: 'Co tabulka za vás nehlídá',
        watch: [
            'Odpočinek aspoň 11 hodin mezi směnami a 35 hodin v týdnu. Víc v průvodci [Přestávky a odpočinek](/docs/breaks-and-rest).',
            'Směna nejvýš 12 hodin, po 6 hodinách přestávka aspoň 30 minut.',
            'DPP nejvýš 300 hodin za rok. Spočítejte si to v [kalkulačce DPP](/docs/dpp-calculator).',
            'Práce ve svátek: náhradní volno nebo příplatek. Přehled na stránce [Svátky a fond pracovní doby](/docs/holidays).',
        ],
    },
};

const EN: DocsCopy = {
    metaTitle: 'Shiftella docs: features, guides and tools',
    metaDescription:
        'A Czech DPP calculator, public holidays and working-time fund, a rota template, guides to the Czech Labour Code and help for every part of Shiftella, with a live demo. Free, in English, Czech, Slovak and Ukrainian.',
    eyebrow: 'Documentation',
    title: 'Shiftella documentation',
    sub: 'A how-to for every feature of the app that you can try straight away in the live demo. Plus guides to the Czech Labour Code and free shift-planning tools.',
    search: 'Search the docs',
    noResults: 'Nothing found for “{q}”. Try another word.',
    demoCta: 'Open the live demo',
    demoNote: 'A sample café, no sign-up, nothing is saved.',
    nav: { overview: 'Overview', contents: 'Contents', tools: 'Free tools', guides: 'Guides', app: 'App features' },
    sections: {
        tools: { title: 'Free tools', sub: 'Calculators and a template for the numbers you need when planning. No sign-up.' },
        guides: { title: 'Czech Labour Code guides', sub: 'The rules for shift rotas in plain words.' },
        app: { title: 'App features', sub: 'What each feature does and how to use it, step by step. Every how-to has a button that opens the live demo on that very screen.' },
    },
    kind: { tool: 'Tool', guide: 'Guide', article: 'Feature' },
    tryTitle: 'Try it yourself',
    tryText: 'A sample café, right on the {screen} screen. Follow the steps and click around; nothing is saved.',
    tryTextNoScreen: 'A sample café in the app. Follow the steps and click around; nothing is saved.',
    tryButton: 'Try it in the demo',
    liveTitle: 'Live demo',
    liveStart: 'Start the demo here',
    liveRestart: 'Restart',
    liveFullScreen: 'Full screen',
    liveLoading: 'Loading the demo…',
    liveBlocked: 'The demo can’t be shown here. Open it in a new tab.',
    liveFrameTitle: 'Shiftella live demo',
    tipLabel: 'Tip',
    moreInTopic: 'More in this section',
    czechPage: 'Standalone page (Czech)',
    prev: 'Previous',
    next: 'Next',
    faq: 'Questions and answers',
    lawNote: 'Czech labour law applies; figures for 2026 and 2027. A guide only, not a replacement for a payroll accountant or a lawyer.',
    cta: {
        title: 'A rota that checks the rules for you',
        sub: 'Shiftella flags short rest, the DPP limit and work on public holidays while you plan.',
        button: 'Start free',
    },
    dpp: {
        title: 'DPP calculator',
        eyebrow: 'DPP — agreement to complete a job',
        summary: 'When a casual worker reaches 300 hours and whether their pay is subject to insurance.',
        lead: 'DPP (dohoda o provedení práce) is the Czech short-term contract: at most 300 hours a year with one employer. Enter the hours worked so far and the hours a week you plan; the calculator shows when the 300-hour limit is reached and whether the average month reaches the insurance threshold.',
        year: 'Year',
        worked: 'Worked this year (hours)',
        from: 'Plan from',
        perWeek: 'Hours a week',
        rate: 'Pay per hour (CZK)',
        privacy: 'Counted for one employer. Nothing is sent anywhere; it runs in your browser.',
        result: 'Result',
        limitTitle: '300-hour limit',
        remaining: 'Left until the limit',
        planned: 'Planned to year end',
        limitOn: 'Limit reached on',
        notThisYear: 'not this year',
        insuranceTitle: 'Insurance',
        monthly: 'Average month',
        threshold: 'Insurance threshold',
        maxUnder: 'Most hours a month below it',
        overLimit: 'The plan goes {h} over the 300-hour limit. Move the rest to a DPČ or an employment contract, or spread it differently.',
        withinLimit: 'The plan stays within the 300-hour limit with one employer until the end of the year.',
        insured: 'The average month ({pay}) reaches the {threshold} threshold: social and health insurance is paid from such a month.',
        notInsured: 'The average month ({pay}) stays under the {threshold} threshold: no insurance is paid from it. Watch individual months; the actual pay decides.',
        belowMin: 'The pay is below the minimum wage of {min} an hour ({year}). The minimum wage applies to DPP too.',
        rulesTitle: 'DPP rules at a glance',
        rules: [
            '**{hours} hours per calendar year** with one employer. All DPPs with that employer count together. (§ 75 of the Czech Labour Code)',
            'Insurance is paid for a month in which DPP income from one employer reaches **{t2026} (2026)** or **{t2027} (2027)**, on the whole income for that month.',
            'The minimum wage applies to agreements too: **{m2026}** an hour in 2026 and **{m2027}** in 2027.',
            'Since October 2023 people on agreements get the same supplements for work on public holidays, at night and at weekends as employees.',
            'A casual worker must get the rota in writing at least **3 days ahead** unless agreed otherwise. (§ 74(2) of the Czech Labour Code)',
            'Rest and breaks apply the same way: at least 11 hours between shifts, shifts of at most 12 hours, a break after 6 hours. More in [Breaks and rest](/docs/breaks-and-rest).',
            'Since 2024 people on agreements are entitled to paid holiday if the agreement lasted at least 4 weeks and they worked at least 80 hours in the year.',
        ],
        howTitle: 'How the calculator counts',
        how: [
            'Hours left are 300 minus the hours worked. The plan to year end is hours a week times the weeks from the chosen day to 31 December.',
            'The average month is hours a week × pay × 52 / 12. The actual pay in each month decides, though: a month with 4 or 5 Fridays comes out differently. Close to the threshold, check each month.',
            'If the plan goes over 300 hours, the rest cannot be worked on another DPP with the same employer. Options: a DPČ (at most 20 hours a week on average), a part-time contract, or more people on the rota.',
        ],
    },
    holidays: {
        title: 'Public holidays and working-time fund',
        eyebrow: 'For shift planning',
        summary: 'Czech public holidays 2026 and 2027, when shops close, working days per month and time off in lieu.',
        lead: 'What you need when planning around Czech public holidays: the dates, when large shops must close, how many working days each month has, and what people who work on a holiday are owed.',
        holidaysTitle: 'Public holidays {year}',
        date: 'Date',
        name: 'Holiday',
        shops: 'Shops over 200 m²',
        shopsState: { open: 'open', closed: 'closed', afternoon: 'closed from 12:00' },
        weekend: 'weekend',
        fundTitle: 'Working-time fund {year}',
        fundText: 'Working days and hours for a Monday–Friday week. The fund (fond pracovní doby) is the hours actually worked in the month, with holidays on weekdays taken out. “With holidays” counts them in: that many hours are paid on a monthly salary. For shift work the fund follows the rota.',
        month: 'Month',
        workdays: 'Working days',
        holidaysOnWeekdays: 'Holidays on Mon–Fri: {n}',
        fund40: '40 h/week',
        fund40paid: 'With holidays',
        fund375: '37.5 h/week',
        total: 'Total',
        workTitle: 'Working on a public holiday',
        work: [
            'Whoever works on a public holiday is owed **time off in lieu** (náhradní volno) of the same length, paid. The employer must give it by the end of the third month after the holiday, or at another agreed time. (§ 115 of the Czech Labour Code)',
            'Instead of time off you can agree on a **supplement** of at least the average earnings for each hour worked on the holiday.',
            'Since October 2023 this applies to people on DPP and DPČ too.',
            'In Shiftella, hours worked on a holiday are added to the time-off-in-lieu balance automatically, visible to the manager and the employee.',
        ],
        calcHours: 'Worked on the holiday (hours)',
        calcRate: 'Average hourly earnings (CZK)',
        calcTimeOff: 'Time off in lieu',
        calcOr: 'Or a supplement of at least',
        calcNote: 'On top of the pay for the hours worked. Other supplements (night, weekend) add up.',
        names: {
            'Den obnovy samostatného českého státu, Nový rok': "Restoration Day of the Independent Czech State; New Year's Day",
            'Velký pátek': 'Good Friday',
            'Velikonoční pondělí': 'Easter Monday',
            'Svátek práce': 'Labour Day',
            'Den vítězství': 'Victory in Europe Day',
            'Den slovanských věrozvěstů Cyrila a Metoděje': 'Saints Cyril and Methodius Day',
            'Den upálení mistra Jana Husa': 'Jan Hus Day',
            'Den české státnosti': 'Czech Statehood Day (St Wenceslas)',
            'Den vzniku samostatného československého státu': 'Independent Czechoslovak State Day',
            'Den boje za svobodu a demokracii a Mezinárodní den studentstva': "Struggle for Freedom and Democracy Day; International Students' Day",
            'Štědrý den': 'Christmas Eve',
            '1. svátek vánoční': 'Christmas Day',
            '2. svátek vánoční': "St Stephen's Day",
        },
    },
    template: {
        title: 'Rota template',
        eyebrow: 'Excel download',
        summary: 'A monthly people × days rota with hour and shift totals. For Excel, Google Sheets and LibreOffice.',
        lead: 'The monthly “people × days” rota you know from paper. Type the shift length into the cells; the sheet adds up each person’s hours and shifts and shows how many people work each day. No sign-up, no macros.',
        download: 'Download the template (.xlsx)',
        fileNote: 'English version, {size}. Opens in Excel, Google Sheets, LibreOffice or Numbers.',
        otherLanguages: 'Other languages:',
        featuresTitle: 'What it does',
        features: [
            'Day numbers and weekdays follow the date in cell E1: type the first day of the month.',
            'Up to 20 people, each with a contract type (HPP = employment, DPP, DPČ).',
            'Monthly hours and number of shifts for each person.',
            'People on shift and hours for each day.',
            'A how-to sheet with the Czech labour-law rules worth watching.',
        ],
        previewCaption: 'Preview of the first four days. The template has the whole month.',
        preview: { name: 'Name', contract: 'Contract', hours: 'Hours', onShift: 'People on shift' },
        stepsTitle: 'How to use it',
        steps: [
            'Type the first day of the month into cell E1, e.g. 1 Feb 2027.',
            'Fill in the people and their contract type.',
            'Type the shift length in hours into a day’s cell: 8, 7.5, 6 … An empty cell is a day off.',
            'Totals of hours, shifts and people on shift calculate themselves.',
            'Send the rota to the team at least 2 weeks ahead (DPP and DPČ: at least 3 days).',
        ],
        watchTitle: 'What a spreadsheet won’t check for you',
        watch: [
            'At least 11 hours of rest between shifts and 35 hours a week. More in [Breaks and rest](/docs/breaks-and-rest).',
            'Shifts of at most 12 hours, a break of at least 30 minutes after 6 hours.',
            'DPP at most 300 hours a year. Work it out in the [DPP calculator](/docs/dpp-calculator).',
            'Work on public holidays: time off in lieu or a supplement. See [Public holidays and working-time fund](/docs/holidays).',
        ],
    },
};

const SK: DocsCopy = {
    metaTitle: 'Dokumentácia Shiftelly: funkcie, sprievodcovia a nástroje',
    metaDescription:
        'Kalkulačka DPP, sviatky a fond pracovného času v Česku, šablóna rozpisu zmien, sprievodcovia českým Zákonníkom práce a pomocník k aplikácii Shiftella so živým demom. Zadarmo, po slovensky, česky, anglicky aj ukrajinsky.',
    eyebrow: 'Dokumentácia',
    title: 'Dokumentácia Shiftelly',
    sub: 'Návod ku každej funkcii aplikácie, ktorý si hneď vyskúšate v živom deme. K tomu sprievodcovia českým Zákonníkom práce a nástroje zadarmo na plánovanie zmien.',
    search: 'Hľadať v dokumentácii',
    noResults: 'Na „{q}“ sa nič nenašlo. Skúste iné slovo.',
    demoCta: 'Otvoriť živé demo',
    demoNote: 'Ukážková kaviareň bez registrácie, nič sa neukladá.',
    nav: { overview: 'Prehľad', contents: 'Obsah', tools: 'Nástroje zadarmo', guides: 'Sprievodcovia', app: 'Funkcie aplikácie' },
    sections: {
        tools: { title: 'Nástroje zadarmo', sub: 'Kalkulačky a šablóna, ktoré spočítajú to, čo pri plánovaní potrebujete. Bez registrácie.' },
        guides: { title: 'Sprievodcovia Zákonníkom práce', sub: 'Pravidlá pre rozpis zmien zrozumiteľne a bez paragrafovej hmly.' },
        app: { title: 'Funkcie aplikácie', sub: 'Čo ktorá funkcia vie a ako ju použiť, krok za krokom. Pri každom návode tlačidlo, ktoré otvorí živé demo priamo na danej obrazovke.' },
    },
    kind: { tool: 'Nástroj', guide: 'Sprievodca', article: 'Funkcia' },
    tryTitle: 'Vyskúšajte si to',
    tryText: 'Ukážková kaviareň priamo na obrazovke {screen}. Klikajte podľa krokov návodu, nič sa neukladá.',
    tryTextNoScreen: 'Ukážková kaviareň v aplikácii. Klikajte podľa krokov návodu, nič sa neukladá.',
    tryButton: 'Vyskúšať v deme',
    liveTitle: 'Živé demo',
    liveStart: 'Spustiť demo tu',
    liveRestart: 'Znova',
    liveFullScreen: 'Celá obrazovka',
    liveLoading: 'Demo sa načítava…',
    liveBlocked: 'Demo sa tu nedá zobraziť. Otvorte ho v novej karte.',
    liveFrameTitle: 'Živé demo Shiftelly',
    tipLabel: 'Tip',
    moreInTopic: 'Ďalšie návody v tejto časti',
    czechPage: 'Samostatná stránka (po česky)',
    prev: 'Predchádzajúce',
    next: 'Ďalšie',
    faq: 'Časté otázky',
    lawNote: 'Platí český Zákonník práce, údaje pre roky 2026 a 2027. Orientačný prehľad, nenahrádza mzdovú účtovníčku ani právnika.',
    cta: {
        title: 'Rozpis zmien, ktorý pravidlá stráži sám',
        sub: 'Shiftella upozorní na krátky odpočinok, limit DPP aj prácu vo sviatok už pri plánovaní.',
        button: 'Začať zadarmo',
    },
    dpp: {
        title: 'Kalkulačka DPP',
        eyebrow: 'Dohoda o provedení práce',
        summary: 'Kedy brigádnik vyčerpá 300 hodín a či sa z jeho zárobku platí poistenie.',
        lead: 'DPP (česká dohoda o provedení práce) je najviac 300 hodín ročne u jedného zamestnávateľa. Zadajte, koľko hodín má brigádnik tento rok odpracovaných a koľko hodín týždenne plánujete. Kalkulačka ukáže, kedy narazí na limit a či jeho priemerný mesiac dosiahne hranicu poistenia.',
        year: 'Rok',
        worked: 'Tento rok odpracované (hodín)',
        from: 'Plán od',
        perWeek: 'Hodín týždenne',
        rate: 'Odmena za hodinu (Kč)',
        privacy: 'Počíta sa u jedného zamestnávateľa. Nič sa nikam neodosiela, výpočet beží vo vašom prehliadači.',
        result: 'Výsledok',
        limitTitle: 'Limit 300 hodín',
        remaining: 'Zostáva do limitu',
        planned: 'Plán do konca roka',
        limitOn: 'Limit vyčerpá',
        notThisYear: 'tento rok nie',
        insuranceTitle: 'Poistenie',
        monthly: 'Priemerný mesiac',
        threshold: 'Hranica poistenia',
        maxUnder: 'Najviac hodín mesačne pod hranicou',
        overLimit: 'Plán prekročí limit 300 hodín o {h}. Zvyšok práce treba previesť na DPČ alebo pracovný pomer, prípadne ho rozdeliť inak.',
        withinLimit: 'Plán sa do konca roka zmestí do limitu 300 hodín u jedného zamestnávateľa.',
        insured: 'Priemerný mesiac ({pay}) dosiahne hranicu {threshold}: z takého mesiaca sa platí sociálne a zdravotné poistenie.',
        notInsured: 'Priemerný mesiac ({pay}) zostane pod hranicou {threshold}: poistenie sa z neho neplatí. Sledujte jednotlivé mesiace, rozhoduje skutočná výplata.',
        belowMin: 'Odmena je nižšia ako minimálna mzda {min} za hodinu ({year}). Na DPP sa minimálna mzda vzťahuje tiež.',
        rulesTitle: 'Pravidlá DPP v skratke',
        rules: [
            '**{hours} hodín za kalendárny rok** u jedného zamestnávateľa. Do limitu sa sčítajú všetky DPP s týmto zamestnávateľom. (§ 75 českého Zákonníka práce)',
            'Poistenie sa platí za mesiac, v ktorom príjem z DPP u jedného zamestnávateľa dosiahne **{t2026} (2026)** alebo **{t2027} (2027)**, a to z celého príjmu za ten mesiac.',
            'Minimálna mzda platí aj pre dohody: **{m2026}** za hodinu v roku 2026 a **{m2027}** v roku 2027.',
            'Od októbra 2023 majú ľudia na dohodu nárok na príplatky za prácu vo sviatok, v noci a cez víkend rovnako ako zamestnanci.',
            'Rozvrh zmien musí brigádnik dostať písomne aspoň **3 dni vopred**, ak sa nedohodnete inak. (§ 74 ods. 2 českého Zákonníka práce)',
            'Odpočinok a prestávky platia rovnako: aspoň 11 hodín medzi zmenami, zmena najviac 12 hodín, po 6 hodinách prestávka. Viac v sprievodcovi [Prestávky a odpočinok](/docs/breaks-and-rest).',
            'Od roku 2024 majú nárok na dovolenku aj ľudia na dohodu, ak dohoda trvala aspoň 4 týždne a v roku odpracovali aspoň 80 hodín.',
        ],
        howTitle: 'Ako kalkulačka počíta',
        how: [
            'Zostávajúce hodiny sú 300 mínus odpracované hodiny. Plán do konca roka je počet hodín týždenne krát počet týždňov od zvoleného dňa do 31. 12.',
            'Priemerný mesiac je hodiny týždenne × odmena × 52 / 12. Rozhoduje však skutočná výplata v každom mesiaci: mesiac so 4 alebo 5 piatkami vyjde inak. Keď ste blízko hranice, sledujte jednotlivé mesiace.',
            'Keď plán prekročí 300 hodín, zvyšok nejde odpracovať na ďalšiu DPP u toho istého zamestnávateľa. Možnosti: DPČ (najviac 20 hodín týždenne v priemere), kratší úväzok alebo rozdeliť zmeny medzi viac ľudí.',
        ],
    },
    holidays: {
        title: 'Sviatky a fond pracovného času',
        eyebrow: 'Na plánovanie zmien',
        summary: 'České sviatky 2026 a 2027, kedy majú obchody zatvorené, pracovné dni po mesiacoch a náhradné voľno.',
        lead: 'Všetko, čo potrebujete pri plánovaní okolo českých sviatkov: kedy sviatky sú, kedy majú veľké obchody zatvorené, koľko pracovných dní má ktorý mesiac a čo patrí ľuďom, ktorí vo sviatok pracujú.',
        holidaysTitle: 'Sviatky {year}',
        date: 'Dátum',
        name: 'Sviatok',
        shops: 'Obchody nad 200 m²',
        shopsState: { open: 'otvorené', closed: 'zatvorené', afternoon: 'od 12:00 zatvorené' },
        weekend: 'víkend',
        fundTitle: 'Fond pracovného času {year}',
        fundText: 'Pracovné dni a hodiny pre týždeň pondelok až piatok. Fond sú hodiny, ktoré sa v mesiaci naozaj odpracujú (sviatky v pracovný deň sa odpočítajú). „So sviatkami“ počíta aj sviatky v pracovné dni: toľko hodín zaplatíte pri mesačnej mzde. V zmenovej prevádzke sa fond počíta podľa rozvrhu zmien.',
        month: 'Mesiac',
        workdays: 'Pracovné dni',
        holidaysOnWeekdays: 'Sviatky v Po–Pi: {n}',
        fund40: '40 h/týždeň',
        fund40paid: 'So sviatkami',
        fund375: '37,5 h/týždeň',
        total: 'Spolu',
        workTitle: 'Práca vo sviatok',
        work: [
            'Kto pracuje vo sviatok, má nárok na **náhradné voľno** v rovnakom rozsahu a za ten čas dostáva náhradu mzdy. Zamestnávateľ ho musí dať najneskôr do konca tretieho mesiaca po sviatku alebo v inak dohodnutom čase. (§ 115 českého Zákonníka práce)',
            'Namiesto náhradného voľna sa môžete dohodnúť na **príplatku** aspoň vo výške priemerného zárobku za každú hodinu odpracovanú vo sviatok.',
            'Od októbra 2023 to platí aj pre ľudí na DPP a DPČ.',
            'V Shiftelle sa hodiny odpracované vo sviatok samy pripíšu do zostatku náhradného voľna a zostatok vidí vedúci aj zamestnanec.',
        ],
        calcHours: 'Odpracované vo sviatok (hodín)',
        calcRate: 'Priemerný hodinový zárobok (Kč)',
        calcTimeOff: 'Náhradné voľno',
        calcOr: 'Alebo príplatok najmenej',
        calcNote: 'Okrem toho dostane mzdu za odpracovaný čas. Ďalšie príplatky (noc, víkend) sa sčítajú.',
        names: {
            'Den obnovy samostatného českého státu, Nový rok': 'Deň obnovy samostatného českého štátu, Nový rok',
            'Velký pátek': 'Veľký piatok',
            'Velikonoční pondělí': 'Veľkonočný pondelok',
            'Svátek práce': 'Sviatok práce',
            'Den vítězství': 'Deň víťazstva',
            'Den slovanských věrozvěstů Cyrila a Metoděje': 'Deň slovanských vierozvestov Cyrila a Metoda',
            'Den upálení mistra Jana Husa': 'Deň upálenia majstra Jána Husa',
            'Den české státnosti': 'Deň českej štátnosti',
            'Den vzniku samostatného československého státu': 'Deň vzniku samostatného československého štátu',
            'Den boje za svobodu a demokracii a Mezinárodní den studentstva': 'Deň boja za slobodu a demokraciu a Medzinárodný deň študentstva',
            'Štědrý den': 'Štedrý deň',
            '1. svátek vánoční': 'Prvý sviatok vianočný',
            '2. svátek vánoční': 'Druhý sviatok vianočný',
        },
    },
    template: {
        title: 'Šablóna rozpisu zmien',
        eyebrow: 'Excel na stiahnutie',
        summary: 'Mesačný rozpis ľudia × dni so súčtami hodín a zmien. Pre Excel, Tabuľky Google aj LibreOffice.',
        lead: 'Mesačný rozpis „ľudia × dni“, aký poznáte z papiera. Do buniek píšete dĺžku zmeny, tabuľka sčíta hodiny a zmeny každého človeka a ukáže, koľko ľudí je ktorý deň v práci. Bez registrácie, bez makier.',
        download: 'Stiahnuť šablónu (.xlsx)',
        fileNote: 'Slovenská verzia, {size}. Otvoríte v Exceli, Tabuľkách Google, LibreOffice alebo Numbers.',
        otherLanguages: 'Ďalšie jazyky:',
        featuresTitle: 'Čo šablóna vie',
        features: [
            'Dni a dni v týždni sa prepočítajú podľa dátumu v bunke E1, stačí zadať prvý deň mesiaca.',
            'Až 20 ľudí, pri každom typ zmluvy (HPP, DPP, DPČ).',
            'Súčet hodín a počet zmien za mesiac pri každom človeku.',
            'Počet ľudí na zmene a hodiny za každý deň.',
            'Hárok s návodom a pravidlami Zákonníka práce, ktoré treba sledovať.',
        ],
        previewCaption: 'Náhľad prvých štyroch dní. Šablóna má celý mesiac.',
        preview: { name: 'Meno', contract: 'Zmluva', hours: 'Hodín', onShift: 'Ľudí na zmene' },
        stepsTitle: 'Ako šablónu použiť',
        steps: [
            'Do bunky E1 napíšte prvý deň mesiaca, napríklad 1. 2. 2027.',
            'Doplňte ľudí a typ ich zmluvy.',
            'Do bunky dňa napíšte dĺžku zmeny v hodinách: 8, 7,5, 6 … Prázdna bunka znamená voľno.',
            'Súčty hodín, zmien a ľudí na zmene sa počítajú samy.',
            'Hotový rozpis pošlite tímu aspoň 2 týždne vopred (pri DPP a DPČ aspoň 3 dni).',
        ],
        watchTitle: 'Čo tabuľka za vás nestráži',
        watch: [
            'Odpočinok aspoň 11 hodín medzi zmenami a 35 hodín v týždni. Viac v sprievodcovi [Prestávky a odpočinok](/docs/breaks-and-rest).',
            'Zmena najviac 12 hodín, po 6 hodinách prestávka aspoň 30 minút.',
            'DPP najviac 300 hodín ročne. Spočítajte si to v [kalkulačke DPP](/docs/dpp-calculator).',
            'Práca vo sviatok: náhradné voľno alebo príplatok. Prehľad na stránke [Sviatky a fond pracovného času](/docs/holidays).',
        ],
    },
};

const UK: DocsCopy = {
    metaTitle: 'Документація Shiftella: функції, посібники та інструменти',
    metaDescription:
        'Калькулятор DPP, свята й фонд робочого часу в Чехії, шаблон графіка змін, посібники з чеського Трудового кодексу та довідка до застосунку Shiftella з живим демо. Безкоштовно, українською, чеською, словацькою та англійською.',
    eyebrow: 'Документація',
    title: 'Документація Shiftella',
    sub: 'Інструкція до кожної функції застосунку, яку можна одразу спробувати в живому демо. А ще посібники з чеського Трудового кодексу та безкоштовні інструменти для планування змін.',
    search: 'Пошук у документації',
    noResults: 'За запитом «{q}» нічого не знайдено. Спробуйте інше слово.',
    demoCta: 'Відкрити живе демо',
    demoNote: 'Демо-кав’ярня без реєстрації, нічого не зберігається.',
    nav: { overview: 'Огляд', contents: 'Зміст', tools: 'Безкоштовні інструменти', guides: 'Посібники', app: 'Функції застосунку' },
    sections: {
        tools: { title: 'Безкоштовні інструменти', sub: 'Калькулятори й шаблон для того, що треба порахувати під час планування. Без реєстрації.' },
        guides: { title: 'Посібники з Трудового кодексу ЧР', sub: 'Правила для графіка змін простими словами.' },
        app: { title: 'Функції застосунку', sub: 'Що вміє кожна функція і як нею користуватися, крок за кроком. У кожній інструкції — кнопка, що відкриває живе демо саме на цьому екрані.' },
    },
    kind: { tool: 'Інструмент', guide: 'Посібник', article: 'Функція' },
    tryTitle: 'Спробуйте самі',
    tryText: 'Кав’ярня-приклад одразу на екрані «{screen}». Натискайте за кроками інструкції, нічого не зберігається.',
    tryTextNoScreen: 'Кав’ярня-приклад у застосунку. Натискайте за кроками інструкції, нічого не зберігається.',
    tryButton: 'Спробувати в демо',
    liveTitle: 'Живе демо',
    liveStart: 'Запустити демо тут',
    liveRestart: 'Спочатку',
    liveFullScreen: 'На весь екран',
    liveLoading: 'Демо завантажується…',
    liveBlocked: 'Тут демо не відкривається. Відкрийте його в новій вкладці.',
    liveFrameTitle: 'Живе демо Shiftella',
    tipLabel: 'Порада',
    moreInTopic: 'Ще в цьому розділі',
    czechPage: 'Окрема сторінка (чеською)',
    prev: 'Попереднє',
    next: 'Далі',
    faq: 'Часті запитання',
    lawNote: 'Діє чеський Трудовий кодекс (zákoník práce), дані за 2026 і 2027 роки. Орієнтовний огляд, не замінює бухгалтера з зарплати чи юриста.',
    cta: {
        title: 'Графік змін, який сам стежить за правилами',
        sub: 'Shiftella попередить про короткий відпочинок, ліміт DPP і роботу у свято ще під час планування.',
        button: 'Почати безкоштовно',
    },
    dpp: {
        title: 'Калькулятор DPP',
        eyebrow: 'DPP — dohoda o provedení práce',
        summary: 'Коли працівник вичерпає 300 годин і чи сплачується з його заробітку страхування.',
        lead: 'DPP (dohoda o provedení práce — договір про виконання роботи) — це не більше 300 годин на рік в одного роботодавця. Вкажіть, скільки годин уже відпрацьовано цього року і скільки годин на тиждень ви плануєте. Калькулятор покаже, коли буде вичерпано ліміт і чи досягне середній місяць межі, з якої сплачується страхування.',
        year: 'Рік',
        worked: 'Відпрацьовано цього року (годин)',
        from: 'План від',
        perWeek: 'Годин на тиждень',
        rate: 'Оплата за годину (Kč)',
        privacy: 'Рахується для одного роботодавця. Нічого нікуди не надсилається, розрахунок працює у вашому браузері.',
        result: 'Результат',
        limitTitle: 'Ліміт 300 годин',
        remaining: 'Залишилось до ліміту',
        planned: 'План до кінця року',
        limitOn: 'Ліміт буде вичерпано',
        notThisYear: 'цього року ні',
        insuranceTitle: 'Страхування',
        monthly: 'Середній місяць',
        threshold: 'Межа страхування',
        maxUnder: 'Найбільше годин на місяць нижче межі',
        overLimit: 'План перевищить ліміт 300 годин на {h}. Решту роботи треба перевести на DPČ або трудовий договір чи розподілити інакше.',
        withinLimit: 'План до кінця року вкладається в ліміт 300 годин в одного роботодавця.',
        insured: 'Середній місяць ({pay}) досягає межі {threshold}: з такого місяця сплачується соціальне й медичне страхування.',
        notInsured: 'Середній місяць ({pay}) залишається нижче межі {threshold}: страхування з нього не сплачується. Стежте за окремими місяцями — вирішує фактична виплата.',
        belowMin: 'Оплата нижча за мінімальну зарплату {min} за годину ({year}). Мінімальна зарплата діє і для DPP.',
        rulesTitle: 'Правила DPP коротко',
        rules: [
            '**{hours} годин за календарний рік** в одного роботодавця. До ліміту рахуються всі DPP з цим роботодавцем. (§ 75 Трудового кодексу ЧР)',
            'Страхування сплачується за місяць, у якому дохід з DPP в одного роботодавця досягає **{t2026} (2026)** або **{t2027} (2027)**, і з усього доходу за цей місяць.',
            'Мінімальна зарплата діє і для договорів: **{m2026}** за годину у 2026 році та **{m2027}** у 2027 році.',
            'З жовтня 2023 року люди на договорах мають право на доплати за роботу у свята, вночі та у вихідні так само, як працівники.',
            'Графік змін працівник на DPP має отримати письмово щонайменше **за 3 дні**, якщо не домовилися інакше. (§ 74 ч. 2 Трудового кодексу ЧР)',
            'Відпочинок і перерви діють так само: щонайменше 11 годин між змінами, зміна не довше 12 годин, після 6 годин — перерва. Детальніше в посібнику [Перерви та відпочинок](/docs/breaks-and-rest).',
            'З 2024 року люди на договорах мають право на відпустку, якщо договір тривав щонайменше 4 тижні і за рік вони відпрацювали щонайменше 80 годин.',
        ],
        howTitle: 'Як рахує калькулятор',
        how: [
            'Залишок годин — це 300 мінус відпрацьовані години. План до кінця року — години на тиждень, помножені на кількість тижнів від обраного дня до 31 грудня.',
            'Середній місяць = години на тиждень × оплата × 52 / 12. Але вирішує фактична виплата кожного місяця: місяць із 4 чи 5 п’ятницями вийде по-різному. Якщо ви близько до межі, стежте за кожним місяцем.',
            'Якщо план перевищує 300 годин, решту не можна відпрацювати на новій DPP у того самого роботодавця. Варіанти: DPČ (у середньому не більше 20 годин на тиждень), неповна зайнятість або розподілити зміни між більшою кількістю людей.',
        ],
    },
    holidays: {
        title: 'Свята та фонд робочого часу',
        eyebrow: 'Для планування змін',
        summary: 'Чеські свята 2026 і 2027 років, коли закриті магазини, робочі дні по місяцях і náhradní volno.',
        lead: 'Усе, що потрібно для планування навколо чеських свят: дати, коли великі магазини мають бути зачинені, скільки робочих днів у кожному місяці та що належить тим, хто працює у свято.',
        holidaysTitle: 'Свята {year}',
        date: 'Дата',
        name: 'Свято',
        shops: 'Магазини понад 200 м²',
        shopsState: { open: 'відчинено', closed: 'зачинено', afternoon: 'зачинено з 12:00' },
        weekend: 'вихідний',
        fundTitle: 'Фонд робочого часу {year}',
        fundText: 'Робочі дні й години для тижня з понеділка по п’ятницю. Фонд (fond pracovní doby) — це години, які в місяці справді відпрацьовуються (свята в робочі дні віднімаються). «Зі святами» рахує й свята в робочі дні: стільки годин оплачується при місячній зарплаті. У змінному режимі фонд рахується за графіком змін.',
        month: 'Місяць',
        workdays: 'Робочі дні',
        holidaysOnWeekdays: 'Свята в Пн–Пт: {n}',
        fund40: '40 год/тиж',
        fund40paid: 'Зі святами',
        fund375: '37,5 год/тиж',
        total: 'Разом',
        workTitle: 'Робота у свято',
        work: [
            'Хто працює у свято, має право на **náhradní volno** (вихідний замість свята) такої ж тривалості з оплатою. Роботодавець має надати його не пізніше кінця третього місяця після свята або в інший погоджений час. (§ 115 Трудового кодексу ЧР)',
            'Замість вихідного можна домовитися про **доплату** щонайменше в розмірі середнього заробітку за кожну годину, відпрацьовану у свято.',
            'З жовтня 2023 року це діє і для людей на DPP та DPČ.',
            'У Shiftella години, відпрацьовані у свято, самі додаються до залишку náhradní volno, і цей залишок бачать і керівник, і працівник.',
        ],
        calcHours: 'Відпрацьовано у свято (годин)',
        calcRate: 'Середній заробіток за годину (Kč)',
        calcTimeOff: 'Náhradní volno',
        calcOr: 'Або доплата щонайменше',
        calcNote: 'Крім того, працівник отримує зарплату за відпрацьований час. Інші доплати (ніч, вихідні) додаються.',
        names: {
            'Den obnovy samostatného českého státu, Nový rok': 'День відновлення незалежної Чеської держави, Новий рік',
            'Velký pátek': 'Страсна п’ятниця',
            'Velikonoční pondělí': 'Великодній понеділок',
            'Svátek práce': 'Свято праці',
            'Den vítězství': 'День перемоги над нацизмом',
            'Den slovanských věrozvěstů Cyrila a Metoděje': 'День слов’янських просвітителів Кирила і Мефодія',
            'Den upálení mistra Jana Husa': 'День спалення магістра Яна Гуса',
            'Den české státnosti': 'День чеської державності',
            'Den vzniku samostatného československého státu': 'День утворення незалежної Чехословацької держави',
            'Den boje za svobodu a demokracii a Mezinárodní den studentstva': 'День боротьби за свободу і демократію та Міжнародний день студентів',
            'Štědrý den': 'Святвечір',
            '1. svátek vánoční': 'Різдво, перший день',
            '2. svátek vánoční': 'Різдво, другий день',
        },
    },
    template: {
        title: 'Шаблон графіка змін',
        eyebrow: 'Excel для завантаження',
        summary: 'Місячний графік «люди × дні» з підсумками годин і змін. Для Excel, Google Таблиць і LibreOffice.',
        lead: 'Місячний графік «люди × дні», як на папері. У клітинки вписуєте тривалість зміни, таблиця сама рахує години й зміни кожної людини та показує, скільки людей працює щодня. Без реєстрації, без макросів.',
        download: 'Завантажити шаблон (.xlsx)',
        fileNote: 'Українська версія, {size}. Відкривається в Excel, Google Таблицях, LibreOffice чи Numbers.',
        otherLanguages: 'Інші мови:',
        featuresTitle: 'Що вміє шаблон',
        features: [
            'Числа й дні тижня перераховуються за датою в клітинці E1: досить ввести перший день місяця.',
            'До 20 людей, для кожного тип договору (HPP — трудовий договір, DPP, DPČ).',
            'Сума годин і кількість змін за місяць для кожної людини.',
            'Кількість людей на зміні та години за кожен день.',
            'Аркуш з інструкцією та правилами Трудового кодексу ЧР, за якими варто стежити.',
        ],
        previewCaption: 'Перші чотири дні для прикладу. У шаблоні — цілий місяць.',
        preview: { name: 'Ім’я', contract: 'Договір', hours: 'Годин', onShift: 'Людей на зміні' },
        stepsTitle: 'Як користуватися',
        steps: [
            'У клітинку E1 впишіть перший день місяця, наприклад 01.02.2027.',
            'Заповніть людей і тип їхнього договору.',
            'У клітинку дня впишіть тривалість зміни в годинах: 8, 7,5, 6 … Порожня клітинка — вихідний.',
            'Суми годин, змін і людей на зміні рахуються самі.',
            'Готовий графік надішліть команді щонайменше за 2 тижні (для DPP і DPČ — щонайменше за 3 дні).',
        ],
        watchTitle: 'За чим таблиця не стежить',
        watch: [
            'Відпочинок щонайменше 11 годин між змінами і 35 годин на тиждень. Детальніше в посібнику [Перерви та відпочинок](/docs/breaks-and-rest).',
            'Зміна не довше 12 годин, після 6 годин — перерва щонайменше 30 хвилин.',
            'DPP — не більше 300 годин на рік. Порахуйте в [калькуляторі DPP](/docs/dpp-calculator).',
            'Робота у свято: náhradní volno або доплата. Огляд на сторінці [Свята та фонд робочого часу](/docs/holidays).',
        ],
    },
};

export const DOCS: Record<Language, DocsCopy> = { cs: CS, en: EN, sk: SK, uk: UK };

/** A holiday's name in the reader's language (Czech is the source). */
export const holidayName = (c: DocsCopy, czech: string) => c.holidays.names[czech] ?? czech;
