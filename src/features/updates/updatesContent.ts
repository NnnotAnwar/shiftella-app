import type { Language } from '@shared/i18n/translations';

/**
 * --- WHAT'S NEW: CONTENT ---
 * The public changelog (/updates on the website, /whats-new in the app),
 * written for users, not developers: what changed for them, in plain words.
 * Typed data in the repo, like the help centre — `Record<Language, …>` makes a
 * missing translation a compile error.
 *
 * Add a post at the TOP for every release (the GitHub Release notes are the
 * source; check each claim against the code). Keep internals out (PR numbers,
 * database, CI), and no prices: the native apps show this page too.
 */

export type UpdateKind = 'new' | 'improved' | 'fixed';

export interface UpdateItem {
    kind: UpdateKind;
    text: string;
}

export interface UpdateText {
    title: string;
    /** One line under the title. */
    summary: string;
    items: UpdateItem[];
}

export interface UpdatePost {
    /** The release version, e.g. "1.16.1". Unique; also the anchor (#v1-16-1). */
    version: string;
    /** Release day (Europe/Prague), YYYY-MM-DD. */
    date: string;
    /** Town name of a minor release (1.x.0); patches have none. */
    codename?: string;
    text: Record<Language, UpdateText>;
}

const n = (text: string): UpdateItem => ({ kind: 'new', text });
const i = (text: string): UpdateItem => ({ kind: 'improved', text });
const f = (text: string): UpdateItem => ({ kind: 'fixed', text });

/** Newest first. */
export const UPDATES: readonly UpdatePost[] = [
    {
        version: '1.16.1',
        date: '2026-12-15',
        text: {
            en: {
                title: 'Kiosk polish and iPhone fixes',
                summary: 'An easier kiosk set-up and a PIN reminder for everyone who clocks in on a tablet.',
                items: [
                    n('A “Use this tablet as a kiosk” link on the sign-in screen. With the next app update, the Android and iPhone apps can also scan the pairing QR code.'),
                    n('A reminder on Home to set your kiosk PIN, for everyone listed on a tablet who has no PIN yet.'),
                    i('Your kiosk PIN is now in Settings → Kiosk (it used to be in your profile).'),
                    i('The kiosk has a refresh button and reloads the list of people every minute, so a PIN set a moment ago works right away.'),
                    i('You can clock out 1 minute after clocking in (it was 2), and the kiosk explains why when you tap too soon.'),
                    f('Opening hours on iPhone: the Opens and Closes fields no longer overlap, and an empty field shows --:--.'),
                ],
            },
            cs: {
                title: 'Vylepšený kiosk a opravy pro iPhone',
                summary: 'Snazší zprovoznění kiosku a připomínka PINu pro každého, kdo se zapisuje na tabletu.',
                items: [
                    n('Na přihlašovací obrazovce je odkaz „Použít tablet jako kiosk“. S příští aktualizací aplikace půjde v Androidu i na iPhonu načíst párovací QR kód.'),
                    n('Kdo je na tabletu v seznamu a ještě nemá PIN, uvidí na Domů připomínku, ať si ho nastaví.'),
                    i('PIN pro kiosk je nově v Nastavení → Kiosk (dřív byl v profilu).'),
                    i('Kiosk má tlačítko pro obnovení a seznam lidí se načítá každou minutu, takže čerstvě nastavený PIN funguje hned.'),
                    i('Odchod jde zapsat minutu po příchodu (dřív za dvě) a kiosk vysvětlí, proč to ještě nejde.'),
                    f('Otevírací doba na iPhonu: pole „Otevírá“ a „Zavírá“ se už nepřekrývají a prázdné pole ukazuje --:--.'),
                ],
            },
            sk: {
                title: 'Vylepšený kiosk a opravy pre iPhone',
                summary: 'Jednoduchšie spustenie kiosku a pripomienka PIN-u pre každého, kto sa zapisuje na tablete.',
                items: [
                    n('Na prihlasovacej obrazovke je odkaz „Použiť tablet ako kiosk“. S ďalšou aktualizáciou aplikácie pôjde v Androide aj na iPhone načítať párovací QR kód.'),
                    n('Kto je na tablete v zozname a ešte nemá PIN, uvidí na Domov pripomienku, aby si ho nastavil.'),
                    i('Vlastný PIN pre kiosk je po novom v Nastaveniach → Kiosk (predtým bol v profile).'),
                    i('Kiosk má tlačidlo na obnovenie a zoznam ľudí sa načítava každú minútu, takže práve nastavený PIN funguje hneď.'),
                    i('Odchod sa dá zapísať minútu po príchode (predtým o dve) a kiosk vysvetlí, prečo to ešte nejde.'),
                    f('Otváracie hodiny na iPhone: polia „Otvára“ a „Zatvára“ sa už neprekrývajú a prázdne pole ukazuje --:--.'),
                ],
            },
            uk: {
                title: 'Покращений кіоск і виправлення для iPhone',
                summary: 'Простіше налаштування кіоску й нагадування про PIN для всіх, хто відмічається на планшеті.',
                items: [
                    n('На екрані входу є посилання «Використати планшет як кіоск». З наступним оновленням застосунку на Android та iPhone можна буде й сканувати QR-код для підключення.'),
                    n('Хто є у списку на планшеті, але ще не має PIN, побачить на головній нагадування його встановити.'),
                    i('Власний PIN для кіоску тепер у Налаштуваннях → Кіоск (раніше був у профілі).'),
                    i('Кіоск має кнопку оновлення й щохвилини оновлює список людей, тож щойно встановлений PIN працює одразу.'),
                    i('Відмітити відхід можна через хвилину після приходу (було дві), а кіоск пояснює, чому ще зарано.'),
                    f('Години роботи на iPhone: поля «Відкривається» і «Закривається» більше не накладаються, а порожнє поле показує --:--.'),
                ],
            },
        },
    },
    {
        version: '1.16.0',
        date: '2026-12-15',
        codename: 'Hradec',
        text: {
            en: {
                title: 'Czech labour law in the rota',
                summary: 'The rota warns about zákoník práce limits but never stops you from saving or publishing.',
                items: [
                    n('Contract types: HPP, DPP or DPČ for each person.'),
                    n('Rota warnings: shifts over 12 hours, DPP over 300 hours a year, DPČ over 20 hours a week on average, overtime limits, and a confirmation when you publish shifts at short notice.'),
                    n('Rota read log: who has opened the published rota and when, with reminders and a CSV export.'),
                    n('Vacation on DPP and DPČ, counted the way the law sets it.'),
                    n('Clock-in only on the venue Wi-Fi: optional for each location, with exceptions for people such as couriers. Clocking out from elsewhere still works and is marked in Timesheets.'),
                    n('Kiosk on a shared tablet at the entrance: everyone clocks in and out with a personal PIN, and the tablet can show who is at work today.'),
                    i('The payroll export (Podklady pro mzdy) adds the contract type, overtime and DPP / DPČ hours since 1 January.'),
                    i('Plans reworked: Team now grows smoothly with your team, and Free includes push notifications and a read-only hours overview.'),
                    f('The Team page no longer fails to load, and no text is cut off on small phones.'),
                ],
            },
            cs: {
                title: 'Zákoník práce v rozpisu směn',
                summary: 'Rozpis upozorní na limity zákoníku práce, ale uložení ani zveřejnění nikdy nezablokuje.',
                items: [
                    n('Druh úvazku: HPP, DPP nebo DPČ u každého člověka.'),
                    n('Upozornění v rozpisu: směna delší než 12 hodin, DPP nad 300 hodin ročně, DPČ v průměru nad 20 hodin týdně, limity přesčasů a potvrzení, když zveřejňujete směny s krátkým předstihem.'),
                    n('Přehled přečtení: kdo a kdy otevřel zveřejněný rozpis, s připomínkami a exportem do CSV.'),
                    n('Dovolená na DPP a DPČ, počítaná tak, jak ji stanoví zákon.'),
                    n('Příchod jen na Wi-Fi podniku: lze zapnout u každého místa, s výjimkami třeba pro kurýry. Odchod odjinud dál funguje a ve Výkazech je označený.'),
                    n('Kiosk na sdíleném tabletu u vchodu: každý zapisuje příchod a odchod vlastním PINem a tablet může ukazovat, kdo je dnes v práci.'),
                    i('Podklady pro mzdy nově obsahují druh úvazku, přesčasy a hodiny na DPP a DPČ od 1. ledna.'),
                    i('Nové tarify: Team roste plynule s velikostí týmu a Free nově zahrnuje push oznámení a přehled odpracovaných hodin (jen pro čtení).'),
                    f('Stránka Tým se zase vždy načte a na malých telefonech už se neořezává text.'),
                ],
            },
            sk: {
                title: 'Zákonník práce v rozpise zmien',
                summary: 'Rozpis upozorní na limity zákonníka práce, ale uloženie ani zverejnenie nikdy nezablokuje.',
                items: [
                    n('Druh úväzku: HPP, DPP alebo DPČ pri každom človeku.'),
                    n('Upozornenia v rozpise: zmena dlhšia ako 12 hodín, DPP nad 300 hodín ročne, DPČ v priemere nad 20 hodín týždenne, limity nadčasov a potvrdenie, keď zverejňujete zmeny s krátkym predstihom.'),
                    n('Prehľad prečítania: kto a kedy otvoril zverejnený rozpis, s pripomienkami a exportom do CSV.'),
                    n('Dovolenka na DPP a DPČ, počítaná tak, ako ju stanovuje zákon.'),
                    n('Príchod len na Wi-Fi podniku: dá sa zapnúť pri každom mieste, s výnimkami napríklad pre kuriérov. Odchod odinakiaľ ďalej funguje a vo Výkazoch je označený.'),
                    n('Kiosk na zdieľanom tablete pri vchode: každý zapisuje príchod a odchod vlastným PIN-om a tablet môže ukazovať, kto je dnes v práci.'),
                    i('Podklady pre mzdy po novom obsahujú druh úväzku, nadčasy a hodiny na DPP a DPČ od 1. januára.'),
                    i('Nové tarify: Team rastie plynulo s veľkosťou tímu a Free po novom zahŕňa push upozornenia a prehľad odpracovaných hodín (len na čítanie).'),
                    f('Stránka Tím sa zase vždy načíta a na malých telefónoch sa už neorezáva text.'),
                ],
            },
            uk: {
                title: 'Чеське трудове право в графіку',
                summary: 'Графік попереджає про обмеження zákoník práce, але ніколи не заважає зберегти чи опублікувати його.',
                items: [
                    n('Тип договору: HPP, DPP або DPČ для кожної людини.'),
                    n('Попередження в графіку: зміна понад 12 годин, DPP понад 300 годин на рік, DPČ у середньому понад 20 годин на тиждень, ліміти понаднормових і підтвердження, коли ви публікуєте зміни з коротким попередженням.'),
                    n('Журнал прочитання: хто й коли відкрив опублікований графік, з нагадуваннями та експортом у CSV.'),
                    n('Відпустка на DPP і DPČ, порахована так, як визначає закон.'),
                    n('Прихід лише в Wi-Fi закладу: вмикається для кожної локації, з винятками, наприклад, для кур’єрів. Відхід з іншого місця й далі працює та позначається в Табелях.'),
                    n('Кіоск на спільному планшеті біля входу: кожен відмічає прихід і відхід власним PIN, а планшет може показувати, хто сьогодні на роботі.'),
                    i('Експорт для зарплати (Podklady pro mzdy) тепер містить тип договору, понаднормові та години на DPP і DPČ з 1 січня.'),
                    i('Нові тарифи: Team плавно зростає разом із командою, а Free тепер має push-сповіщення й перегляд відпрацьованих годин (лише читання).'),
                    f('Сторінка Команда знову завжди завантажується, а на малих телефонах текст більше не обрізається.'),
                ],
            },
        },
    },
    {
        version: '1.15.0',
        date: '2026-12-10',
        codename: 'Gruna',
        text: {
            en: {
                title: 'Better on phones, a demo for everyone',
                summary: 'Phone-friendly screens, role filters and a demo you can open without an account.',
                items: [
                    n('Open the demo from the sign-in screen and look around without an account, in your language.'),
                    n('Filter by role on Team, Schedule and Timesheets.'),
                    n('A refresh button that reloads everything on screen.'),
                    n('Sign-up spots a mistyped e-mail address (“Did you mean …@gmail.com?”).'),
                    i('Phones: cards instead of wide tables, nothing slides sideways, and menus stay on screen.'),
                    i('A new organization is guided to add its first location.'),
                    i('Billing is ready for the end of the free beta: you see the exact amount before changing your plan, and the payment pages are in your language. Payments stay off during the beta.'),
                    i('Safer invite links and sign-in.'),
                ],
            },
            cs: {
                title: 'Lepší na telefonu a demo pro každého',
                summary: 'Obrazovky přizpůsobené telefonu, filtr podle role a demo, které otevřete bez účtu.',
                items: [
                    n('Demo otevřete z přihlašovací obrazovky a prohlédnete si ho bez účtu, ve svém jazyce.'),
                    n('Filtr podle role v Týmu, Rozpisu a Výkazech.'),
                    n('Tlačítko pro obnovení, které znovu načte vše na obrazovce.'),
                    n('Registrace pozná překlep v e-mailu („Nemysleli jste …@gmail.com?“).'),
                    i('Telefony: karty místo širokých tabulek, nic neujíždí do strany a nabídky zůstávají na obrazovce.'),
                    i('Nová organizace dostane návod, jak přidat první místo.'),
                    i('Platby jsou připravené na konec bezplatné bety: před změnou tarifu uvidíte přesnou částku a platební stránky jsou ve vašem jazyce. Během bety se nic neplatí.'),
                    i('Bezpečnější pozvánky a přihlášení.'),
                ],
            },
            sk: {
                title: 'Lepšie na telefóne a demo pre každého',
                summary: 'Obrazovky prispôsobené telefónu, filter podľa roly a demo, ktoré otvoríte bez účtu.',
                items: [
                    n('Demo otvoríte z prihlasovacej obrazovky a pozriete si ho bez účtu, vo svojom jazyku.'),
                    n('Filter podľa roly v Tíme, Rozpise a Výkazoch.'),
                    n('Tlačidlo na obnovenie, ktoré znova načíta všetko na obrazovke.'),
                    n('Registrácia spozná preklep v e-maile („Nemysleli ste …@gmail.com?“).'),
                    i('Telefóny: karty namiesto širokých tabuliek, nič neuteká do strany a ponuky zostávajú na obrazovke.'),
                    i('Nová organizácia dostane návod, ako pridať prvé miesto.'),
                    i('Platby sú pripravené na koniec bezplatnej bety: pred zmenou tarifu uvidíte presnú sumu a platobné stránky sú vo vašom jazyku. Počas bety sa nič neplatí.'),
                    i('Bezpečnejšie pozvánky a prihlásenie.'),
                ],
            },
            uk: {
                title: 'Зручніше на телефоні й демо для всіх',
                summary: 'Екрани для телефона, фільтр за роллю та демо, яке можна відкрити без акаунта.',
                items: [
                    n('Демо відкривається з екрана входу: подивіться все без акаунта, своєю мовою.'),
                    n('Фільтр за роллю в Команді, Графіку й Табелях.'),
                    n('Кнопка оновлення, що заново завантажує все на екрані.'),
                    n('Реєстрація помічає помилку в e-mail («Можливо, ви мали на увазі …@gmail.com?»).'),
                    i('Телефони: картки замість широких таблиць, нічого не з’їжджає вбік, а меню лишаються на екрані.'),
                    i('Нова організація отримує підказку, як додати першу локацію.'),
                    i('Оплата готова до кінця безкоштовної бети: перед зміною тарифу ви бачите точну суму, а сторінки оплати вашою мовою. Під час бети нічого платити не треба.'),
                    i('Безпечніші запрошення та вхід.'),
                ],
            },
        },
    },
    {
        version: '1.14.0',
        date: '2026-11-25',
        codename: 'Frýdlant',
        text: {
            en: {
                title: 'Time off, shift notes and payroll',
                summary: 'Leave in hours, handovers between shifts, a payroll export and two new languages.',
                items: [
                    n('Leave: more absence types, vacation balance in hours, part-day requests and náhradní volno for work on public holidays.'),
                    n('Shift notes and handover: the next person at the location sees your note and marks it read.'),
                    n('Rota cost: wages and overtime in the schedule before you publish.'),
                    n('Payroll export (Podklady pro mzdy) to Excel, CSV or Money S3.'),
                    n('Owner analytics: hours against the plan, labour cost, absences and lateness.'),
                    n('Employee documents (contracts, health certificates, trainings) with expiry reminders.'),
                    n('Shift reminders, a morning summary and announcements for chosen locations or roles, with read receipts.'),
                    n('Demo data: try Shiftella on a filled-in café and remove it with one tap.'),
                    n('A help centre and “Send feedback” right in the app.'),
                    n('Slovak and Ukrainian, in the app and on the website.'),
                    i('A page that explains how to delete your account.'),
                ],
            },
            cs: {
                title: 'Volno, poznámky ke směnám a mzdy',
                summary: 'Dovolená v hodinách, předávka mezi směnami, podklady pro mzdy a dva nové jazyky.',
                items: [
                    n('Volno: víc druhů nepřítomnosti, zůstatek dovolené v hodinách, žádosti na část dne a náhradní volno za práci ve svátek.'),
                    n('Poznámky ke směně a předávka: další člověk na místě vaši poznámku uvidí a označí jako přečtenou.'),
                    n('Náklady rozpisu: mzdy a přesčasy vidíte v rozpisu ještě před zveřejněním.'),
                    n('Podklady pro mzdy do Excelu, CSV nebo Money S3.'),
                    n('Přehledy pro majitele: hodiny proti plánu, mzdové náklady, nepřítomnost a pozdní příchody.'),
                    n('Dokumenty zaměstnanců (smlouvy, zdravotní průkazy, školení) s upozorněním na konec platnosti.'),
                    n('Připomínky směn, ranní souhrn a oznámení pro vybraná místa nebo role, s potvrzením přečtení.'),
                    n('Ukázková data: vyzkoušejte Shiftellu na zaplněné kavárně a jedním klepnutím je zase smažte.'),
                    n('Nápověda a „Poslat zpětnou vazbu“ přímo v aplikaci.'),
                    n('Slovenština a ukrajinština v aplikaci i na webu.'),
                    i('Stránka s návodem, jak smazat účet.'),
                ],
            },
            sk: {
                title: 'Voľno, poznámky k zmenám a mzdy',
                summary: 'Dovolenka v hodinách, odovzdávka medzi zmenami, podklady pre mzdy a dva nové jazyky.',
                items: [
                    n('Voľno: viac druhov neprítomnosti, zostatok dovolenky v hodinách, žiadosti na časť dňa a náhradné voľno za prácu vo sviatok.'),
                    n('Poznámky k zmene a odovzdávka: ďalší človek na mieste vašu poznámku uvidí a označí ako prečítanú.'),
                    n('Náklady rozpisu: mzdy a nadčasy vidíte v rozpise ešte pred zverejnením.'),
                    n('Podklady pre mzdy do Excelu, CSV alebo Money S3.'),
                    n('Prehľady pre majiteľov: hodiny oproti plánu, mzdové náklady, neprítomnosť a neskoré príchody.'),
                    n('Dokumenty zamestnancov (zmluvy, zdravotné preukazy, školenia) s upozornením na koniec platnosti.'),
                    n('Pripomienky zmien, ranný súhrn a oznámenia pre vybrané miesta alebo roly, s potvrdením prečítania.'),
                    n('Ukážkové dáta: vyskúšajte Shiftellu na zaplnenej kaviarni a jedným ťuknutím ich zase zmažte.'),
                    n('Pomocník a „Poslať spätnú väzbu“ priamo v aplikácii.'),
                    n('Slovenčina a ukrajinčina v aplikácii aj na webe.'),
                    i('Stránka s návodom, ako zmazať účet.'),
                ],
            },
            uk: {
                title: 'Відпустки, нотатки до змін і зарплата',
                summary: 'Відпустка в годинах, передача між змінами, експорт для зарплати та дві нові мови.',
                items: [
                    n('Відсутності: більше видів, залишок відпустки в годинах, заявки на частину дня та náhradní volno за роботу у свята.'),
                    n('Нотатки до зміни й передача: наступна людина на локації побачить вашу нотатку й позначить її прочитаною.'),
                    n('Вартість графіка: зарплати й понаднормові видно в графіку ще до публікації.'),
                    n('Експорт для зарплати (Podklady pro mzdy) в Excel, CSV або Money S3.'),
                    n('Аналітика для власника: години проти плану, витрати на зарплату, відсутності й запізнення.'),
                    n('Документи працівників (договори, медичні книжки, навчання) з нагадуванням про кінець дії.'),
                    n('Нагадування про зміни, ранкове зведення та оголошення для вибраних локацій чи ролей, з підтвердженням прочитання.'),
                    n('Демо-дані: спробуйте Shiftella на заповненій кав’ярні й видаліть їх одним дотиком.'),
                    n('Довідка й «Надіслати відгук» прямо в застосунку.'),
                    n('Словацька та українська в застосунку й на сайті.'),
                    i('Сторінка з поясненням, як видалити акаунт.'),
                ],
            },
        },
    },
    {
        version: '1.13.0',
        date: '2026-11-24',
        codename: 'Ejpovice',
        text: {
            en: {
                title: 'Telegram, calendar and import',
                summary: 'Your shifts in Telegram and in your calendar, and a whole team imported from Excel.',
                items: [
                    n('Telegram bot @shiftella_bot: your shifts, today, hours and announcements, and managers can approve requests. It also sends a copy of every notification.'),
                    n('Calendar subscription: your published shifts and approved time off in Google, Apple or Outlook Calendar.'),
                    n('Import members from Excel or CSV, with a preview before anyone is invited.'),
                    n('A new website at shiftella.app with features, plans and answers to common questions.'),
                ],
            },
            cs: {
                title: 'Telegram, kalendář a import',
                summary: 'Směny v Telegramu i ve vašem kalendáři a celý tým naimportovaný z Excelu.',
                items: [
                    n('Telegram bot @shiftella_bot: vaše směny, dnešek, hodiny a oznámení, vedoucí mohou schvalovat žádosti. Posílá také kopii každého oznámení.'),
                    n('Odběr kalendáře: zveřejněné směny a schválené volno v kalendáři Google, Apple nebo Outlook.'),
                    n('Import lidí z Excelu nebo CSV, s náhledem ještě před odesláním pozvánek.'),
                    n('Nový web shiftella.app s přehledem funkcí, tarifů a odpověďmi na časté otázky.'),
                ],
            },
            sk: {
                title: 'Telegram, kalendár a import',
                summary: 'Zmeny v Telegrame aj vo vašom kalendári a celý tím naimportovaný z Excelu.',
                items: [
                    n('Telegram bot @shiftella_bot: vaše zmeny, dnešok, hodiny a oznámenia, vedúci môžu schvaľovať žiadosti. Posiela aj kópiu každého upozornenia.'),
                    n('Odber kalendára: zverejnené zmeny a schválené voľno v kalendári Google, Apple alebo Outlook.'),
                    n('Import ľudí z Excelu alebo CSV, s náhľadom ešte pred odoslaním pozvánok.'),
                    n('Nový web shiftella.app s prehľadom funkcií, taríf a odpoveďami na časté otázky.'),
                ],
            },
            uk: {
                title: 'Telegram, календар та імпорт',
                summary: 'Зміни в Telegram і у вашому календарі та вся команда, імпортована з Excel.',
                items: [
                    n('Telegram-бот @shiftella_bot: ваші зміни, сьогодні, години й оголошення, а керівники можуть схвалювати заявки. Також надсилає копію кожного сповіщення.'),
                    n('Підписка на календар: опубліковані зміни й схвалені відсутності в календарі Google, Apple або Outlook.'),
                    n('Імпорт людей з Excel або CSV, з переглядом ще до надсилання запрошень.'),
                    n('Новий сайт shiftella.app з можливостями, тарифами й відповідями на часті запитання.'),
                ],
            },
        },
    },
    {
        version: '1.12.0',
        date: '2026-11-22',
        codename: 'Děčín',
        text: {
            en: {
                title: 'Hello, Shiftella',
                summary: 'Planuj Směny is now Shiftella, at shiftella.app.',
                items: [
                    n('A new name, logo and address: shiftella.app.'),
                    n('Plans: Free, Team and Business, and every new organization can try Business free.'),
                    i('Sign-in: a forgotten-password flow, a clear “confirm your e-mail” step, checks as you type and a Caps Lock warning.'),
                    i('A new home on our own server in Germany (EU).'),
                ],
            },
            cs: {
                title: 'Ahoj, Shiftello',
                summary: 'Z Planuj Směny je Shiftella, na adrese shiftella.app.',
                items: [
                    n('Nové jméno, logo i adresa: shiftella.app.'),
                    n('Tarify Free, Team a Business. Každá nová organizace si může Business vyzkoušet zdarma.'),
                    i('Přihlášení: obnovení zapomenutého hesla, jasný krok „potvrďte e-mail“, kontrola polí při psaní a upozornění na Caps Lock.'),
                    i('Nový domov na vlastním serveru v Německu (EU).'),
                ],
            },
            sk: {
                title: 'Ahoj, Shiftella',
                summary: 'Z Planuj Směny je Shiftella, na adrese shiftella.app.',
                items: [
                    n('Nové meno, logo aj adresa: shiftella.app.'),
                    n('Tarify Free, Team a Business. Každá nová organizácia si môže Business vyskúšať zadarmo.'),
                    i('Prihlásenie: obnovenie zabudnutého hesla, jasný krok „potvrďte e-mail“, kontrola polí pri písaní a upozornenie na Caps Lock.'),
                    i('Nový domov na vlastnom serveri v Nemecku (EÚ).'),
                ],
            },
            uk: {
                title: 'Привіт, Shiftella',
                summary: 'Planuj Směny тепер називається Shiftella і живе на shiftella.app.',
                items: [
                    n('Нова назва, логотип і адреса: shiftella.app.'),
                    n('Тарифи Free, Team і Business. Кожна нова організація може спробувати Business безкоштовно.'),
                    i('Вхід: відновлення забутого пароля, зрозумілий крок «підтвердіть e-mail», перевірка полів під час введення й попередження про Caps Lock.'),
                    i('Новий дім на власному сервері в Німеччині (ЄС).'),
                ],
            },
        },
    },
];

/** The newest release in the list. */
export const LATEST_UPDATE = UPDATES[0];

/** URL anchor of a post: "1.16.1" → "v1-16-1". */
export const updateAnchor = (version: string) => `v${version.replace(/\./g, '-')}`;
