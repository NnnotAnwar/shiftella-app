/**
 * --- LEGAL CONTENT ---
 * Privacy Policy, Terms of Service (incl. the paid-subscription terms), the
 * Data Processing Agreement (/dpa, GDPR art. 28) and the account deletion page
 * (the Play Store's "delete account URL") for Shiftella, each in cs, en, sk
 * and uk. Czech is the main, legally binding version; the others are
 * translations of it. A language a document lacks falls back to its base
 * language (BASE_LANGUAGE: sk → cs, uk → en) in `legalContent()`.
 *
 * Every data flow in the Privacy Policy was checked against the code
 * (supabase/migrations, supabase/functions, src/features, index.html,
 * deploy/hetzner). If a flow changes — a new provider, table, export field or
 * retention rule — update all four privacy texts in the same PR. The DPA reuses
 * ORG_DATA, PROCESSORS and TRANSFERS, so it follows automatically.
 *
 * The subscription terms follow docs/billing.md and docs/free-beta.md and take
 * limits, trial length and the Business minimum from billing/plans.ts. If the
 * billing rules change (proration, dunning, cancellation), update the terms.
 *
 * Not legal advice: have a lawyer review it before paid plans launch.
 */

import { APP_URL as SERVICE_URL, SUPPORT_EMAIL } from '@shared/brand';
import { BASE_LANGUAGE, type Language } from '@shared/i18n/translations';
import { BUSINESS_MIN_SEATS, LIMITS, TEAM_INCLUDED_MEMBERS, TRIAL_DAYS } from '@features/billing/plans';
import { businessLine } from '@shared/business';

export type LegalDoc = 'privacy' | 'terms' | 'dpa' | 'deleteAccount';
export type LegalLang = Language;
type BaseLang = 'en' | 'cs';

export interface LegalSection {
    h: string;
    /** Lead paragraph. */
    p: string;
    /** Optional bullet list under the paragraph. */
    items?: string[];
    /** Optional closing paragraph under the list. */
    note?: string;
}
export interface LegalContent {
    title: string;
    updated: string;
    intro: string;
    sections: LegalSection[];
}

/** Privacy contact (support@shiftella.app). */
const PRIVACY_EMAIL = SUPPORT_EMAIL;

/**
 * The operator's identity (GDPR art. 13(1)(a)). While there is no business
 * registration it is the private individual below. The Terms and the DPA then
 * point to /privacy for these details. Once BUSINESS in @shared/business is
 * filled in, every page names the registered business (name, address, IČO and
 * the register) instead.
 */
const PRIVATE_OPERATOR: Record<LegalLang, string> = {
    cs: 'Anuar Kairulla, Argentinská 1023/24, Praha 7, Česká republika',
    en: 'Anuar Kairulla, Argentinská 1023/24, Prague 7, Czech Republic',
    sk: 'Anuar Kairulla, Argentinská 1023/24, Praha 7, Česká republika',
    uk: 'Anuar Kairulla, Argentinská 1023/24, Прага 7, Чеська Республіка',
};

const operator = (lang: LegalLang): string => businessLine(lang) ?? PRIVATE_OPERATOR[lang];
const OPERATOR: Record<LegalLang, string> = {
    cs: operator('cs'),
    en: operator('en'),
    sk: operator('sk'),
    uk: operator('uk'),
};

/** How the Terms intro names the operator: the business once registered, else a pointer to /privacy. */
const TERMS_OPERATOR: Record<LegalLang, string> = {
    cs: businessLine('cs') ? `Provozovatelem je ${businessLine('cs')}.` : 'Kontakt na provozovatele najdete v Zásadách ochrany osobních údajů na /privacy.',
    en: businessLine('en') ? `The operator is ${businessLine('en')}.` : 'The operator’s contact details are in the Privacy Policy at /privacy.',
    sk: businessLine('sk') ? `Poskytovateľom je ${businessLine('sk')}.` : 'Kontakt na poskytovateľa nájdete v Zásadách ochrany osobných údajov na /privacy.',
    uk: businessLine('uk') ? `Постачальник: ${businessLine('uk')}.` : 'Контакти постачальника наведено в Політиці конфіденційності на /privacy.',
};

/** The processor line in the DPA "Parties" section. */
const DPA_PROCESSOR: Record<LegalLang, string> = {
    cs: businessLine('cs') ? `Zpracovatel: ${businessLine('cs')}, kontakt ${SUPPORT_EMAIL}.` : `Zpracovatel: provozovatel Shiftelly. Jeho údaje jsou v Zásadách ochrany osobních údajů na /privacy, kontakt ${SUPPORT_EMAIL}.`,
    en: businessLine('en') ? `Processor: ${businessLine('en')}; contact ${SUPPORT_EMAIL}.` : `Processor: the operator of Shiftella. Its details are in the Privacy Policy at /privacy; contact ${SUPPORT_EMAIL}.`,
    sk: businessLine('sk') ? `Sprostredkovateľ: ${businessLine('sk')}, kontakt ${SUPPORT_EMAIL}.` : `Sprostredkovateľ: poskytovateľ Shiftelly. Jeho údaje sú v Zásadách ochrany osobných údajov na /privacy, kontakt ${SUPPORT_EMAIL}.`,
    uk: businessLine('uk') ? `Обробник: ${businessLine('uk')}, контакт ${SUPPORT_EMAIL}.` : `Обробник: постачальник Shiftella. Його дані наведено в Політиці конфіденційності на /privacy, контакт ${SUPPORT_EMAIL}.`,
};

const PRIVACY_UPDATED: Record<LegalLang, string> = {
    cs: 'Účinné od 24. prosince 2026',
    en: 'Effective from 24 December 2026',
    sk: 'Účinné od 24. decembra 2026',
    uk: 'Діє з 24 грудня 2026 року',
};

// --- Shared by the Privacy Policy and the DPA -------------------------------
// One source, so the two pages can never list different data or providers.

/** Personal data processed for an organization (privacy §3, DPA "types of personal data"). */
const ORG_DATA: Record<LegalLang, string[]> = {
    cs: [
        'Profil: jméno a příjmení, e-mail, uživatelské jméno, telefon a uživatelské jméno na Telegramu (nepovinné, vidí je všichni v organizaci), role, nadřízený, přiřazené pobočky.',
        'Docházka: čas příchodu a odchodu, zvolená pobočka a přesuny mezi pobočkami, poznámky ke směně a k předávce a kdo je četl.',
        'Rozpis: plánované směny, jejich potvrzení, dostupnost, výměny a volné směny.',
        'Nepřítomnost: žádosti o volno a jejich druh (např. dovolená, nemoc, lékař, OČR, náhradní volno, rodičovská dovolená), hodiny, zůstatky dovolené a náhradního volna a jejich úpravy.',
        'Žádosti: o změnu jména nebo role, jiné žádosti a stížnosti. Stížnost lze podat anonymně, schvalovatelé pak nevidí, kdo ji poslal.',
        'Mzdové údaje: hodinová sazba, osobní číslo pro mzdový program, náklady na směny, výkazy a podklady pro mzdy.',
        'Dokumenty: smlouvy, dohody, zdravotní a potravinářský průkaz, školení BOZP a další soubory, případně s datem platnosti.',
        'Oznámení pro tým a kdo je přečetl.',
        'Záznam aktivit: kdo co v organizaci změnil a kdy (např. úprava směny, schválení žádosti, odchod člena).',
        'Přehledy pro majitele: odpracované a plánované hodiny, náklady, absence, pozdní příchody a přesčasy, vypočtené z údajů výše.',
    ],
    en: [
        'Profile: first and last name, email, username, phone number and Telegram username (optional, visible to everyone in the organization), role, manager, assigned locations.',
        'Attendance: clock-in and clock-out times, the chosen location and moves between locations, shift and handover notes and who has read them.',
        'Rota: planned shifts, shift confirmations, availability, swaps and open shifts.',
        'Absence: time-off requests and their type (e.g. vacation, sick day, doctor, child-care leave (OČR), time off in lieu (náhradní volno), parental leave), hours, vacation and time-in-lieu balances and adjustments.',
        'Requests: name or role changes, other requests and complaints. A complaint can be sent anonymously; reviewers then don’t see who sent it.',
        'Pay data: hourly rate, personal number for the payroll program, shift costs, timesheets and payroll exports.',
        'Documents: contracts, agreements, health and food-handling certificates, safety training and other files, optionally with an expiry date.',
        'Team announcements and who has read them.',
        'Activity log: who changed what in the organization and when (e.g. a shift edit, a request approval, a member leaving).',
        'Owner analytics: worked vs. planned hours, costs, absences, late arrivals and overtime, calculated from the data above.',
    ],
    sk: [
        'Profil: meno a priezvisko, e-mail, používateľské meno, telefón a používateľské meno na Telegrame (nepovinné, vidia ich všetci v organizácii), rola, nadriadený, priradené pobočky.',
        'Dochádzka: čas príchodu a odchodu, zvolená pobočka a presuny medzi pobočkami, poznámky k zmene a k odovzdávke a kto ich čítal.',
        'Rozpis: plánované zmeny, ich potvrdenie, dostupnosť, výmeny a voľné zmeny.',
        'Neprítomnosť: žiadosti o voľno a ich druh (napr. dovolenka, choroba, lekár, OČR, náhradné voľno, rodičovská dovolenka), hodiny, zostatky dovolenky a náhradného voľna a ich úpravy.',
        'Žiadosti: o zmenu mena alebo roly, iné žiadosti a sťažnosti. Sťažnosť možno podať anonymne, schvaľovatelia potom nevidia, kto ju poslal.',
        'Mzdové údaje: hodinová sadzba, osobné číslo pre mzdový program, náklady na zmeny, výkazy a podklady pre mzdy.',
        'Dokumenty: zmluvy, dohody, zdravotný a potravinársky preukaz, školenie BOZP a ďalšie súbory, prípadne s dátumom platnosti.',
        'Oznámenia pre tím a kto ich prečítal.',
        'Záznam aktivít: kto čo v organizácii zmenil a kedy (napr. úprava zmeny, schválenie žiadosti, odchod člena).',
        'Prehľady pre majiteľa: odpracované a plánované hodiny, náklady, absencie, neskoré príchody a nadčasy, vypočítané z údajov vyššie.',
    ],
    uk: [
        'Профіль: ім’я та прізвище, e-mail, ім’я користувача, телефон та ім’я користувача в Telegram (необов’язково, їх бачать усі в організації), роль, керівник, призначені філії.',
        'Облік часу: час приходу та відходу, обрана філія і переходи між філіями, нотатки до зміни та передачі зміни і хто їх прочитав.',
        'Графік: заплановані зміни, їх підтвердження, доступність, обміни та вільні зміни.',
        'Відсутність: запити на відгул і їх тип (напр. відпустка, хвороба, лікар, догляд за дитиною (OČR), náhradní volno — відгул за роботу у свято, відпустка по догляду за дитиною), години, залишки відпустки та відгулів і їх коригування.',
        'Запити: на зміну імені чи ролі, інші запити та скарги. Скаргу можна подати анонімно — тоді ті, хто її розглядає, не бачать, хто її надіслав.',
        'Дані про оплату: погодинна ставка, табельний номер для програми нарахування зарплати, витрати на зміни, табелі та дані для нарахування зарплати.',
        'Документи: договори, угоди, санітарна книжка (zdravotní průkaz), посвідчення для роботи з харчовими продуктами, інструктажі з охорони праці та інші файли, за потреби з датою дії.',
        'Оголошення для команди і хто їх прочитав.',
        'Журнал дій: хто що змінив в організації і коли (напр. редагування зміни, схвалення запиту, вихід учасника).',
        'Аналітика для власника: відпрацьовані й заплановані години, витрати, відсутності, запізнення та понаднормові, розраховані з даних вище.',
    ],
};

/** Processors and sub-processors, as both pages name them. */
const PROCESSORS: Record<LegalLang, string[]> = {
    cs: [
        'Supabase Inc. (USA): databáze, přihlašování, úložiště souborů a serverové funkce. Data jsou uložena v EU (Irsko, eu-west-1).',
        'Hetzner Online GmbH (Německo): hosting webové aplikace v EU. Server neukládá záznamy jednotlivých návštěv.',
        'Resend, Inc. (USA): odesílání servisních e-mailů z domény shiftella.app přes region EU (Irsko).',
        'Google (Firebase Cloud Messaging) a na zařízeních Apple služba Apple Push Notification service: doručení push oznámení. Dostanou token zařízení a text oznámení, např. jméno kolegy, pobočku nebo název dokumentu, kterému končí platnost.',
        'Cloudflare, Inc. (USA): DNS domény shiftella.app a přeposílání e-mailů z adresy support@shiftella.app do schránky provozovatele u Googlu (Gmail).',
        'Telegram: jen pokud si bota propojíte, viz Volitelné funkce.',
        'Stripe Payments Europe, Ltd. (Irsko): platby, až spustíme placené tarify. Během bezplatné bety se přes Stripe nic neplatí.',
    ],
    en: [
        'Supabase Inc. (USA): database, sign-in, file storage and server functions. Data is stored in the EU (Ireland, eu-west-1).',
        'Hetzner Online GmbH (Germany): web hosting in the EU. The server keeps no log of individual visits.',
        'Resend, Inc. (USA): sending service emails from the shiftella.app domain through its EU region (Ireland).',
        'Google (Firebase Cloud Messaging) and, on Apple devices, Apple Push Notification service: delivering push notifications. They receive the device token and the notification text, e.g. a colleague’s name, a location or the name of an expiring document.',
        'Cloudflare, Inc. (USA): DNS for shiftella.app and forwarding email sent to support@shiftella.app to the operator’s mailbox at Google (Gmail).',
        'Telegram: only if you link the bot, see Optional features.',
        'Stripe Payments Europe, Ltd. (Ireland): payments, once paid plans start. Nothing is paid through Stripe during the free beta.',
    ],
    sk: [
        'Supabase Inc. (USA): databáza, prihlasovanie, úložisko súborov a serverové funkcie. Údaje sú uložené v EÚ (Írsko, eu-west-1).',
        'Hetzner Online GmbH (Nemecko): hosting webovej aplikácie v EÚ. Server neukladá záznamy jednotlivých návštev.',
        'Resend, Inc. (USA): odosielanie servisných e-mailov z domény shiftella.app cez región EÚ (Írsko).',
        'Google (Firebase Cloud Messaging) a na zariadeniach Apple služba Apple Push Notification service: doručenie push oznámení. Dostanú token zariadenia a text oznámenia, napr. meno kolegu, pobočku alebo názov dokumentu, ktorému končí platnosť.',
        'Cloudflare, Inc. (USA): DNS domény shiftella.app a preposielanie e-mailov z adresy support@shiftella.app do schránky poskytovateľa v Google (Gmail).',
        'Telegram: len ak si bota prepojíte, pozri Voliteľné funkcie.',
        'Stripe Payments Europe, Ltd. (Írsko): platby, keď spustíme platené tarify. Počas bezplatnej bety sa cez Stripe nič neplatí.',
    ],
    uk: [
        'Supabase Inc. (США): база даних, вхід, сховище файлів і серверні функції. Дані зберігаються в ЄС (Ірландія, eu-west-1).',
        'Hetzner Online GmbH (Німеччина): хостинг вебзастосунку в ЄС. Сервер не веде журналу окремих відвідувань.',
        'Resend, Inc. (США): надсилання службових листів із домену shiftella.app через регіон ЄС (Ірландія).',
        'Google (Firebase Cloud Messaging), а на пристроях Apple — Apple Push Notification service: доставка push-сповіщень. Вони отримують токен пристрою і текст сповіщення, напр. ім’я колеги, філію чи назву документа, строк дії якого спливає.',
        'Cloudflare, Inc. (США): DNS домену shiftella.app і пересилання листів з адреси support@shiftella.app до поштової скриньки постачальника в Google (Gmail).',
        'Telegram: лише якщо ви підключите бота, див. Додаткові функції.',
        'Stripe Payments Europe, Ltd. (Ірландія): платежі, коли запрацюють платні тарифи. Під час безкоштовної бети через Stripe нічого не оплачується.',
    ],
};

/** Transfers outside the EU (privacy and DPA). */
const TRANSFERS: Record<LegalLang, string> = {
    cs: 'Údaje ukládáme v EU. Supabase, Resend, Google, Apple, Cloudflare a Stripe jsou americké firmy nebo k údajům mohou mít přístup z USA. Takový přenos chrání rámec EU–USA pro ochranu osobních údajů (Data Privacy Framework), pokud se k němu poskytovatel připojil, jinak standardní smluvní doložky Evropské komise (SCC). Telegram sídlí mimo EU v zemi bez rozhodnutí o odpovídající ochraně. Telegram používáte jen na vlastní žádost a kdykoli ho můžete odpojit.',
    en: 'We store data in the EU. Supabase, Resend, Google, Apple, Cloudflare and Stripe are US companies or may access data from the US. Such transfers are covered by the EU–US Data Privacy Framework where the provider has joined it, otherwise by the European Commission’s Standard Contractual Clauses (SCCs). Telegram is based outside the EU in a country without an adequacy decision. You use Telegram only at your own request and can unlink it at any time.',
    sk: 'Údaje ukladáme v EÚ. Supabase, Resend, Google, Apple, Cloudflare a Stripe sú americké firmy alebo k údajom môžu mať prístup z USA. Taký prenos chráni rámec EÚ – USA pre ochranu osobných údajov (Data Privacy Framework), ak sa k nemu poskytovateľ pripojil, inak štandardné zmluvné doložky Európskej komisie (SCC). Telegram sídli mimo EÚ v krajine bez rozhodnutia o primeranosti ochrany. Telegram používate len na vlastnú žiadosť a kedykoľvek ho môžete odpojiť.',
    uk: 'Ми зберігаємо дані в ЄС. Supabase, Resend, Google, Apple, Cloudflare і Stripe — американські компанії або можуть мати доступ до даних зі США. Таке передавання захищене рамкою ЄС–США щодо захисту даних (Data Privacy Framework), якщо постачальник до неї приєднався, інакше — стандартними договірними положеннями Європейської комісії (SCC). Telegram розташований за межами ЄС у країні без рішення про належний рівень захисту. Telegram ви використовуєте лише на власне прохання і можете відключити його будь-коли.',
};

// --- Privacy Policy: Czech (main version) -------------------------------------

const PRIVACY_CS: LegalContent = {
    title: 'Zásady ochrany osobních údajů',
    updated: PRIVACY_UPDATED.cs,
    intro: `Tyto zásady popisují, jak Shiftella (${SERVICE_URL}, webová a mobilní aplikace pro plánování směn a evidenci docházky malých týmů) zpracovává osobní údaje: jaké, proč, kdo je vidí, jak dlouho je uchováváme a jaká máte práva. Platí pro zaměstnance, vedoucí i majitele organizací, kteří Shiftellu používají, a pro návštěvníky webu.`,
    sections: [
        {
            h: 'Kdo jsme a jak nás kontaktovat',
            p: `Shiftellu provozuje ${OPERATOR.cs}. Služba je zatím v bezplatné beta verzi. S čímkoli, co se týká osobních údajů, nám pište na ${PRIVACY_EMAIL}. Pověřence pro ochranu osobních údajů jsme nejmenovali, protože nám to zákon neukládá.`,
        },
        {
            h: 'Kdo za údaje odpovídá: vaše organizace, nebo my',
            p: 'Organizace (zaměstnavatel, firma, provozovna), která Shiftellu používá, je správcem osobních údajů svých lidí: rozhoduje, koho pozve, co o nich vede a jak dlouho. Shiftella je pro tyto údaje zpracovatelem podle čl. 28 GDPR. Zpracovává je jen podle pokynů organizace a jen proto, aby jí poskytovala službu. Smlouvu o zpracování osobních údajů najdete na /dpa, organizace ji uzavírá přijetím Podmínek použití.',
            note: 'Správcem jsme my u údajů o účtech, předplatném, zpětné vazbě, podpoře a návštěvách webu. Jste-li zaměstnanec, se žádostmi o své pracovní údaje se obracejte nejdřív na svého zaměstnavatele. Napíšete-li nám, žádost mu předáme a pomůžeme ji vyřídit.',
        },
        {
            h: 'Údaje, které zpracováváme pro vaši organizaci',
            p: 'Podle toho, které funkce organizace používá:',
            items: ORG_DATA.cs,
            note: 'Polohu (GPS) nesbíráme, pobočku při příchodu volíte sami. Čas příchodu a odchodu zapisuje server podle svých hodin, ne podle hodin vašeho zařízení. Začátek směny nejde posunout a ukončenou směnu může změnit jen vedoucí. Každou jeho úpravu zapíše záznam aktivit.',
        },
        {
            h: 'Zdravotní údaje',
            p: 'Zdravotní průkaz, druhy nepřítomnosti jako nemoc, lékař nebo OČR a posudky o zdravotní způsobilosti mohou vypovídat o zdraví. Organizace je smí v Shiftelle vést jen v rozsahu, který jí ukládá zákon (např. zákoník práce nebo zákon o ochraně veřejného zdraví), tedy podle čl. 6 odst. 1 písm. c) a čl. 9 odst. 2 písm. b) GDPR. Diagnózy a lékařské zprávy do aplikace nepatří.',
            note: 'Dokumenty leží v neveřejném úložišti. Vidí je jen zaměstnanec a lidé, kterým to organizace povolila, a stahují se přes odkazy platné 60 sekund. Smazáním dokumentu nebo účtu se smaže i soubor.',
        },
        {
            h: 'Údaje, za které odpovídáme my',
            p: 'Jako správce zpracováváme:',
            items: [
                'Účet a přihlášení: e-mail, heslo (ukládá se jen jako hash), časy přihlášení a technické záznamy poskytovatele databáze, např. IP adresu a typ prohlížeče, kvůli zabezpečení. Neúspěšné pokusy o přihlášení počítáme podle IP adresy a uživatelského jména, obojí ukládáme jen jako hash SHA-256.',
                'Organizaci a předplatné: název organizace, tarif a stav zkušební doby. Až spustíme placené tarify, přibude fakturační jméno, e-mail, adresa, DIČ a identifikátor zákazníka u Stripe. Údaje o kartě zadáváte přímo u Stripe, my je nevidíme.',
                'Zpětnou vazbu z aplikace: druh a text zprávy, zda vás smíme kontaktovat, stránku aplikace (bez parametrů), verzi aplikace, jazyk a údaj o prohlížeči (user agent). Upozornění na novou zprávu s vaším jménem, organizací a textem dostává provozovatel jako push oznámení a přes Telegram.',
                'Komunikaci s podporou: e-maily, které nám pošlete, a naše odpovědi.',
                'Otevření aplikace: když se otevře mobilní aplikace (nebo když používáte webovou aplikaci přihlášení), anonymně to započítáme: den, platformu (Android, iOS, web), verzi aplikace, verzi systému (např. Android 16), zemi a to, zda byl někdo přihlášen. Aby se zařízení za den započítalo jen jednou, spojíme IP adresu a typ prohlížeče s náhodným klíčem, který se každý den mění, a uložíme jen výsledný hash SHA-256. IP adresu neukládáme, do zařízení nic neukládáme a záznam nejde spojit s vámi ani napříč dny.',
                'Hlášení chyb: když aplikace spadne nebo narazí na neočekávanou chybu, pošle nám anonymní záznam: text chyby, místo v kódu, stránku aplikace bez parametrů, platformu, verzi aplikace a verzi systému. Neukládáme, kdo jste, vaši organizaci ani IP adresu. E-maily, identifikátory a dlouhá čísla z textu chyby automaticky odstraňujeme.',
                'Návštěvu webu: návštěvy veřejného webu nesledujeme a písma i vše ostatní načítáme z vlastního serveru, takže vaši IP adresu při návštěvě nevidí žádná třetí strana.',
            ],
        },
        {
            h: 'Proč údaje zpracováváme a na jakém základě',
            p: 'Účely a právní základy podle čl. 6 GDPR:',
            items: [
                'Služba pro organizaci: jako zpracovatel na pokyn organizace a na jejím právním základě, obvykle plnění pracovní smlouvy, právní povinnost (např. evidence pracovní doby) a oprávněný zájem na organizaci práce.',
                'Účet, přihlášení a servisní e-maily (pozvánka, potvrzení, obnova hesla): plnění smlouvy, písm. b).',
                'Zabezpečení, prevence zneužití (včetně limitu pokusů o přihlášení), záznam aktivit a oprava chyb: oprávněný zájem, písm. f).',
                'Zpětná vazba, podpora a anonymní počítání otevření aplikace: oprávněný zájem na zlepšování služby a na odpovědi na vaše dotazy, písm. f).',
                'Volitelné funkce (push, Telegram, kalendář): na vaši žádost, když je zapnete. Kdykoli je můžete vypnout.',
                'Fakturace, až spustíme placené tarify: plnění smlouvy a povinnosti podle účetních a daňových předpisů, písm. b) a c).',
            ],
            note: 'Údaje neprodáváme a nepoužíváme k reklamě ani k profilování. Žádná automatizovaná rozhodnutí s právními účinky (čl. 22 GDPR) nepřijímáme. Upozornění na pozdní příchod a přehledy jsou jen informace pro vedoucí, rozhodují lidé.',
        },
        {
            h: 'Kdo vaše údaje uvidí',
            p: 'Uvnitř organizace řídí přístup organizace přes role a oprávnění. Výchozí pravidla:',
            items: [
                'Kolegové vidí vaše jméno, rozpis, aktuální docházku a poznámky k předávce.',
                'Hodinovou sazbu vidíte vy a vedoucí s oprávněním, kolegové ne.',
                'Dokumenty a osobní číslo vidíte vy a lidé nad vámi s oprávněním k týmu nebo k výkazům.',
                'Provozovatel Shiftelly má technický přístup ke všem údajům. Používá ho jen k provozu a zabezpečení služby, k podpoře na žádost organizace a tam, kde to ukládá zákon.',
            ],
            note: 'Mimo organizaci údaje předáváme jen poskytovatelům níže, nebo když to ukládá zákon (např. na žádost soudu nebo policie).',
        },
        {
            h: 'Zpracovatelé a další příjemci',
            p: 'Shiftellu provozujeme s těmito poskytovateli:',
            items: PROCESSORS.cs,
        },
        {
            h: 'Předávání mimo EU',
            p: TRANSFERS.cs,
        },
        {
            h: 'Volitelné funkce',
            p: 'Tyto funkce zapínáte sami:',
            items: [
                'Push oznámení: po povolení v zařízení uložíme jeho token. Kategorie oznámení nastavíte v Nastavení. Odhlášením se token z daného zařízení odstraní.',
                'Telegram: propojení začíná jednorázovým kódem platným 10 minut, ukládáme jen jeho hash. Pak uložíme ID chatu a vaše uživatelské jméno v Telegramu. Bot posílá stejné zprávy jako push oznámení, včetně celého textu týmových oznámení, a umí vyřídit žádosti, pokud k tomu máte oprávnění. Zprávy zpracovává Telegram podle svých pravidel. Odpojíte ho v Nastavení nebo příkazem /stop.',
                'Kalendář (ICS): odkaz obsahuje tajný náhodný klíč. Kdo ho zná, uvidí vaše zveřejněné směny (30 dní zpět a 180 dní dopředu) a schválené volno. Kalendář, do kterého odkaz přidáte (Google, Apple, Outlook…), si data pravidelně stahuje. Odkaz můžete kdykoli vyměnit nebo vypnout.',
                'Biometrický zámek v mobilní aplikaci: otisk prstu nebo obličej ověřuje jen systém zařízení, k nám se nic nedostane.',
                'Ukázková data: vymyšlené osoby a směny, které si majitel může vložit a jedním klepnutím smazat. Neobsahují údaje skutečných lidí.',
            ],
        },
        {
            h: 'Cookies a úložiště v zařízení',
            p: 'Reklamní ani analytické cookies a sledovací nástroje nepoužíváme. Aplikace si do úložiště prohlížeče (localStorage, v mobilní aplikaci do úložiště aplikace) ukládá jen to, co potřebuje k fungování: přihlášení, jazyk, vzhled a formát času, výchozí a nedávné pobočky, stav postranního panelu a skrytých tipů, token push oznámení (aby šel při odhlášení zrušit) a nastavení biometrického zámku. Tyto údaje zůstávají ve vašem zařízení a souhlas nevyžadují. Přihlášení smažete odhlášením, zbytek vymazáním dat webu v prohlížeči.',
        },
        {
            h: 'Jak dlouho údaje uchováváme',
            p: 'Automatické mazání po uplynutí určité doby zatím nemáme. Platí:',
            items: [
                'Pracovní údaje uchováváme, dokud je organizace nesmaže nebo neodebere člena. Dobu uchování určuje organizace jako správce.',
                'Odebráním člena nebo smazáním vlastního účtu (Nastavení → Smazat účet) smažeme profil, docházku, rozpis, volno, žádosti, mzdové údaje, dokumenty včetně souborů, poznámky, zpětnou vazbu, tokeny a propojení s Telegramem a kalendářem. Organizace by si předtím měla stáhnout výkazy, které musí ze zákona uchovat.',
                'V záznamu aktivit organizace zůstanou položky o vás i s vaším jménem (např. „X opustil tým“) a oznámení, která jste napsali, zůstanou bez autora. Zmizí se smazáním organizace.',
                'Organizaci smažeme na žádost jejího majitele, až z ní odejdou všichni členové. Smaže se s ní vše, co k ní patří.',
                'E-maily podpory uchováváme po dobu nutnou k vyřízení věci a k ochraně našich práv.',
                'Fakturační doklady (po spuštění placených tarifů) uchováváme po dobu, kterou ukládají účetní a daňové předpisy, nejvýš 10 let.',
                'Kódy pro Telegram platí 10 minut. Počítadla neúspěšných přihlášení zapomínáme po jednom dni, záznam o odeslaném ranním přehledu po 7 dnech. Denní klíč pro počítání otevření aplikace mažeme další den, anonymní denní počty po 13 měsících, hlášení chyb po 90 dnech.',
                'Zálohy databáze dělá Supabase automaticky a drží je omezenou dobu. Smazané údaje z nich zmizí, jakmile se zálohy obmění.',
            ],
        },
        {
            h: 'Zabezpečení',
            p: 'Komunikace je šifrovaná (HTTPS s HSTS) a uložená data šifruje poskytovatel databáze. Každá organizace vidí jen svá data a přístup uvnitř ní řídí role. Hlídá to přímo databáze (Row Level Security), ne jen aplikace. Hesla (nejméně 8 znaků) a kódy pro Telegram ukládáme jen jako hash, dokumenty v neveřejném úložišti s krátkodobými odkazy. Po opakovaných neúspěšných pokusech o přihlášení se přihlášení na 15 minut zablokuje. Čas příchodu a odchodu určuje server. Push oznámení odesílá jen naše vlastní databáze, nikdo zvenčí. Web má přísnou bezpečnostní politiku obsahu (CSP), změny v organizaci se zapisují do záznamu aktivit a správci si mohou v mobilní aplikaci zapnout biometrický zámek.',
            note: 'Pokud dojde k porušení zabezpečení, oznámíme ho bez zbytečného odkladu organizaci a v zákonné lhůtě i ÚOOÚ a dotčeným osobám.',
        },
        {
            h: 'Vaše práva',
            p: 'Podle GDPR máte právo:',
            items: [
                'na přístup a přenositelnost: v Nastavení si stáhnete své údaje ve formátu JSON (profil, docházka, rozpis, volno, oznámení a zpětná vazba). Ostatní údaje vidíte v aplikaci, nebo vám je na požádání pošleme;',
                'na opravu: uživatelské jméno, telefon a Telegram změníte v profilu, změnu jména si vyžádáte v aplikaci, ostatní opraví vaše organizace nebo my;',
                'na výmaz: účet smažete sami v Nastavení. Poslední správce organizace, ve které jsou další členové, musí správu nejdřív předat;',
                'na omezení zpracování a vznést námitku proti zpracování na základě oprávněného zájmu;',
                'kdykoli vypnout volitelnou funkci nebo odvolat souhlas, aniž by to ovlivnilo dřívější zpracování;',
                'podat stížnost u Úřadu pro ochranu osobních údajů (Pplk. Sochora 27, 170 00 Praha 7, www.uoou.cz) nebo u dozorového úřadu v zemi EU, kde žijete či pracujete.',
            ],
            note: `Žádosti posílejte na ${PRIVACY_EMAIL}. Odpovíme do jednoho měsíce. Žádosti o pracovní údaje vyřizujeme spolu s vaší organizací.`,
        },
        {
            h: 'Děti',
            p: 'Shiftella není určena osobám mladším 15 let. Pokud zjistíme, že takový účet vznikl, smažeme ho.',
        },
        {
            h: 'Změny zásad',
            p: 'Zásady upravíme, když se změní služba nebo předpisy. Datum účinnosti je nahoře. O podstatných změnách vás předem informujeme v aplikaci nebo e-mailem.',
        },
    ],
};

// --- Privacy Policy: English ---------------------------------------------------

const PRIVACY_EN: LegalContent = {
    title: 'Privacy Policy',
    updated: PRIVACY_UPDATED.en,
    intro: `This policy explains how Shiftella (${SERVICE_URL}, a web and mobile app for shift planning and attendance for small teams) handles personal data: what we process, why, who sees it, how long we keep it and what your rights are. It applies to employees, managers and owners of organizations that use Shiftella, and to visitors of the website. The Czech version is the main one.`,
    sections: [
        {
            h: 'Who we are and how to reach us',
            p: `Shiftella is operated by ${OPERATOR.en}. The service is currently in a free beta. For anything about personal data, email ${PRIVACY_EMAIL}. We have not appointed a data protection officer, as the law does not require one for us.`,
        },
        {
            h: 'Who is responsible: your organization or us',
            p: 'The organization (employer, company, venue) that uses Shiftella is the controller of its people’s personal data: it decides whom to invite, what to record about them and for how long. For that data Shiftella is a processor under Art. 28 GDPR. We process it only on the organization’s instructions and only to provide the service to it. The Data Processing Agreement is at /dpa; the organization concludes it by accepting the Terms of Service.',
            note: 'We are the controller for account, subscription, feedback, support and website data. If you are an employee, please send requests about your work data to your employer first. If you write to us, we pass the request on and help to handle it.',
        },
        {
            h: 'Data we process for your organization',
            p: 'Depending on which features the organization uses:',
            items: ORG_DATA.en,
            note: 'We don’t collect location (GPS); you pick the location when clocking in. Clock-in and clock-out times are set by the server’s clock, not your device’s. The start of a shift can’t be moved, and only a manager can change a finished shift. Every such change is recorded in the activity log.',
        },
        {
            h: 'Health data',
            p: 'A health certificate (zdravotní průkaz), absence types such as sick day, doctor or OČR, and medical fitness assessments can reveal information about health. An organization may keep them in Shiftella only to the extent the law requires (e.g. the Labour Code or the Public Health Protection Act), i.e. under Art. 6(1)(c) and Art. 9(2)(b) GDPR. Diagnoses and medical reports do not belong in the app.',
            note: 'Documents are kept in private storage. Only the employee and people the organization has allowed can see them, and they are downloaded through links valid for 60 seconds. Deleting a document or an account also deletes the file.',
        },
        {
            h: 'Data we are responsible for',
            p: 'As controller we process:',
            items: [
                'Account and sign-in: email, password (stored only as a hash), sign-in times and the database provider’s technical logs, e.g. IP address and browser type, for security. Failed sign-in attempts are counted per IP address and per username, both stored only as SHA-256 hashes.',
                'Organization and subscription: organization name, plan and trial status. Once paid plans start: billing name, email, address, VAT ID and the Stripe customer ID. You enter card details directly at Stripe; we never see them.',
                'In-app feedback: the type and text of the message, whether we may contact you, the app page (without parameters), app version, language and browser details (user agent). The operator is alerted to a new message, with your name, organization and the text, by push notification and via Telegram.',
                'Support communication: emails you send us and our replies.',
                'App opens: when the mobile app is opened (or when you use the web app while signed in), we count it anonymously: the day, platform (Android, iOS, web), app version, system version (e.g. Android 16), country and whether someone was signed in. To count a device only once a day, we combine the IP address and browser type with a random key that changes every day and keep only the resulting SHA-256 hash. We don’t store the IP address, nothing is saved on your device, and the count can’t be linked to you or across days.',
                'Error reports: when the app crashes or hits an unexpected error, it sends us an anonymous record: the error text, the place in the code, the app page without parameters, platform, app version and system version. We don’t store who you are, your organization or your IP address. Emails, identifiers and long numbers are removed from the error text automatically.',
                'Website visits: we don’t track visits to the public website, and fonts and everything else load from our own server, so no third party sees your IP address when you visit.',
            ],
        },
        {
            h: 'Why we process data and on what legal basis',
            p: 'Purposes and legal bases under Art. 6 GDPR:',
            items: [
                'The service for your organization: as a processor, on the organization’s instructions and its legal basis, usually performance of the employment contract, a legal obligation (e.g. working-time records) and its legitimate interest in organizing work.',
                'Your account, sign-in and service emails (invitation, confirmation, password reset): performance of a contract, point (b).',
                'Security, abuse prevention (including the sign-in attempt limit), the activity log and fixing bugs: legitimate interest, point (f).',
                'Feedback, support and the anonymous app-open count: legitimate interest in improving the service and answering you, point (f).',
                'Optional features (push, Telegram, calendar): at your request when you turn them on. You can turn them off at any time.',
                'Billing, once paid plans start: performance of a contract and obligations under accounting and tax law, points (b) and (c).',
            ],
            note: 'We don’t sell data or use it for advertising or profiling. We make no automated decisions with legal effects (Art. 22 GDPR). Late-arrival alerts and analytics are information for managers; people make the decisions.',
        },
        {
            h: 'Who sees your data',
            p: 'Inside an organization, access is set by the organization through roles and permissions. By default:',
            items: [
                'Colleagues see your name, the rota, current attendance and handover notes.',
                'Your hourly rate is visible to you and to managers with permission, not to colleagues.',
                'Documents and your personal number are visible to you and to people above you with team or timesheet permission.',
                'The Shiftella operator has technical access to all data. It uses it only to run and secure the service, for support at the organization’s request, and where the law requires.',
            ],
            note: 'Outside the organization, we share data only with the providers below, or where the law requires (e.g. at the request of a court or the police).',
        },
        {
            h: 'Processors and other recipients',
            p: 'We run Shiftella with these providers:',
            items: PROCESSORS.en,
        },
        {
            h: 'Transfers outside the EU',
            p: TRANSFERS.en,
        },
        {
            h: 'Optional features',
            p: 'You turn these on yourself:',
            items: [
                'Push notifications: once you allow them on your device, we store its token. You choose notification categories in Settings. Signing out removes the token from that device.',
                'Telegram: linking starts with a one-time code valid for 10 minutes; we store only its hash. We then store the chat ID and your Telegram username. The bot sends the same messages as push notifications, including the full text of team announcements, and can handle requests if you have permission to. Telegram processes the messages under its own terms. Unlink it in Settings or with /stop.',
                'Calendar (ICS): the link contains a secret random key. Anyone who has it can see your published shifts (30 days back, 180 days ahead) and approved time off. The calendar you add it to (Google, Apple, Outlook…) fetches the data regularly. You can replace or turn off the link at any time.',
                'Biometric lock in the mobile app: your fingerprint or face is checked only by your device’s system; nothing reaches us.',
                'Demo data: made-up people and shifts that an owner can add and remove with one tap. It contains no real people’s data.',
            ],
        },
        {
            h: 'Cookies and on-device storage',
            p: 'We use no advertising or analytics cookies and no tracking tools. The app keeps in your browser’s storage (localStorage, or app storage in the mobile app) only what it needs to work: your sign-in, language, theme and time format, default and recent locations, sidebar and dismissed-tip state, the push token (so it can be removed when you sign out) and the biometric lock setting. This stays on your device and needs no consent. Signing out removes the sign-in; clearing the site’s data in your browser removes the rest.',
        },
        {
            h: 'How long we keep data',
            p: 'There is no automatic deletion after a set period yet. This applies:',
            items: [
                'Work data is kept until the organization deletes it or removes the member. The organization, as controller, decides how long.',
                'When a member is removed or deletes their own account (Settings → Delete account), we delete the profile, attendance, rota, time off, requests, pay data, documents including the files, notes, feedback, tokens and the Telegram and calendar links. The organization should first download any timesheets it must keep by law.',
                'The organization’s activity log keeps entries about you, including your name (e.g. “X left the team”), and announcements you wrote stay without an author. They go when the organization is deleted.',
                'We delete an organization at its owner’s request once all members have left. Everything that belongs to it is deleted with it.',
                'Support emails are kept as long as needed to resolve the matter and to protect our rights.',
                'Billing records (once paid plans start) are kept for the period required by accounting and tax law, at most 10 years.',
                'Telegram codes expire after 10 minutes. Failed sign-in counters are forgotten after a day, the record of a sent morning digest after 7 days. The daily key for the app-open count is deleted the next day, the anonymous daily counts after 13 months, error reports after 90 days.',
                'Supabase makes database backups automatically and keeps them for a limited time. Deleted data disappears from them as the backups rotate.',
            ],
        },
        {
            h: 'Security',
            p: 'Traffic is encrypted (HTTPS with HSTS) and the database provider encrypts stored data. Each organization sees only its own data, and roles control access inside it. The database itself enforces this (Row Level Security), not just the app. Passwords (at least 8 characters) and Telegram codes are stored only as hashes, documents in private storage with short-lived links. After repeated failed sign-in attempts, sign-in is locked for 15 minutes. Clock-in and clock-out times are set by the server. Push notifications can be triggered only by our own database, not from outside. The website has a strict Content Security Policy, changes in an organization are written to the activity log, and admins can turn on a biometric lock in the mobile app.',
            note: 'If a security breach occurs, we inform the organization without undue delay and, within the legal deadline, the Czech data protection authority (ÚOOÚ) and the people affected.',
        },
        {
            h: 'Your rights',
            p: 'Under the GDPR you have the right to:',
            items: [
                'access and portability: download your data as JSON in Settings (profile, attendance, rota, time off, notifications and feedback). Other data you can see in the app, or we send it on request;',
                'rectification: change your username, phone and Telegram in your profile and request a name change in the app; anything else your organization or we correct;',
                'erasure: delete your account yourself in Settings. The last admin of an organization that still has other members must hand over admin rights first;',
                'restriction of processing, and to object to processing based on legitimate interest;',
                'turn off an optional feature or withdraw consent at any time, without affecting earlier processing;',
                'lodge a complaint with the Office for Personal Data Protection (ÚOOÚ, Pplk. Sochora 27, 170 00 Praha 7, www.uoou.cz) or with the supervisory authority of the EU country where you live or work.',
            ],
            note: `Send requests to ${PRIVACY_EMAIL}. We reply within one month. Requests about work data are handled together with your organization.`,
        },
        {
            h: 'Children',
            p: 'Shiftella is not intended for people under 15. If we learn that such an account exists, we delete it.',
        },
        {
            h: 'Changes to this policy',
            p: 'We update this policy when the service or the law changes. The effective date is at the top. We tell you about significant changes in advance, in the app or by email.',
        },
    ],
};

// --- Privacy Policy: Slovak ----------------------------------------------------
// Terminology: in Slovak GDPR language "prevádzkovateľ" means controller, so the
// service operator is "poskytovateľ" here.

const PRIVACY_SK: LegalContent = {
    title: 'Zásady ochrany osobných údajov',
    updated: PRIVACY_UPDATED.sk,
    intro: `Tieto zásady opisujú, ako Shiftella (${SERVICE_URL}, webová a mobilná aplikácia na plánovanie zmien a evidenciu dochádzky malých tímov) spracúva osobné údaje: aké, prečo, kto ich vidí, ako dlho ich uchovávame a aké máte práva. Platia pre zamestnancov, vedúcich aj majiteľov organizácií, ktorí Shiftellu používajú, a pre návštevníkov webu. Hlavná je česká verzia.`,
    sections: [
        {
            h: 'Kto sme a ako nás kontaktovať',
            p: `Shiftellu poskytuje ${OPERATOR.sk}. Služba je zatiaľ v bezplatnej beta verzii. So všetkým, čo sa týka osobných údajov, nám píšte na ${PRIVACY_EMAIL}. Zodpovednú osobu sme nevymenovali, pretože nám to zákon neukladá.`,
        },
        {
            h: 'Kto za údaje zodpovedá: vaša organizácia, alebo my',
            p: 'Organizácia (zamestnávateľ, firma, prevádzka), ktorá Shiftellu používa, je prevádzkovateľom osobných údajov svojich ľudí: rozhoduje, koho pozve, čo o nich vedie a ako dlho. Shiftella je pre tieto údaje sprostredkovateľom podľa čl. 28 GDPR. Spracúva ich len podľa pokynov organizácie a len preto, aby jej poskytovala službu. Zmluvu o spracúvaní osobných údajov nájdete na /dpa, organizácia ju uzatvára prijatím Podmienok používania.',
            note: 'Prevádzkovateľom sme my pri údajoch o účtoch, predplatnom, spätnej väzbe, podpore a návštevách webu. Ak ste zamestnanec, so žiadosťami o svoje pracovné údaje sa obracajte najprv na svojho zamestnávateľa. Ak napíšete nám, žiadosť mu odovzdáme a pomôžeme ju vybaviť.',
        },
        {
            h: 'Údaje, ktoré spracúvame pre vašu organizáciu',
            p: 'Podľa toho, ktoré funkcie organizácia používa:',
            items: ORG_DATA.sk,
            note: 'Polohu (GPS) nezbierame, pobočku pri príchode volíte sami. Čas príchodu a odchodu zapisuje server podľa svojich hodín, nie podľa hodín vášho zariadenia. Začiatok zmeny nemožno posunúť a ukončenú zmenu môže zmeniť len vedúci. Každú jeho úpravu zapíše záznam aktivít.',
        },
        {
            h: 'Údaje o zdraví',
            p: 'Zdravotný preukaz, druhy neprítomnosti ako choroba, lekár alebo OČR a posudky o zdravotnej spôsobilosti môžu vypovedať o zdraví. Organizácia ich smie v Shiftelle viesť len v rozsahu, ktorý jej ukladá zákon (napr. zákonník práce alebo predpisy o ochrane verejného zdravia), teda podľa čl. 6 ods. 1 písm. c) a čl. 9 ods. 2 písm. b) GDPR. Diagnózy a lekárske správy do aplikácie nepatria.',
            note: 'Dokumenty sú v neverejnom úložisku. Vidí ich len zamestnanec a ľudia, ktorým to organizácia povolila, a sťahujú sa cez odkazy platné 60 sekúnd. Zmazaním dokumentu alebo účtu sa zmaže aj súbor.',
        },
        {
            h: 'Údaje, za ktoré zodpovedáme my',
            p: 'Ako prevádzkovateľ spracúvame:',
            items: [
                'Účet a prihlásenie: e-mail, heslo (ukladá sa len ako hash), časy prihlásenia a technické záznamy poskytovateľa databázy, napr. IP adresu a typ prehliadača, kvôli zabezpečeniu. Neúspešné pokusy o prihlásenie počítame podľa IP adresy a používateľského mena, oboje ukladáme len ako hash SHA-256.',
                'Organizáciu a predplatné: názov organizácie, tarifu a stav skúšobnej doby. Keď spustíme platené tarify, pribudne fakturačné meno, e-mail, adresa, DIČ a identifikátor zákazníka v Stripe. Údaje o karte zadávate priamo v Stripe, my ich nevidíme.',
                'Spätnú väzbu z aplikácie: druh a text správy, či vás smieme kontaktovať, stránku aplikácie (bez parametrov), verziu aplikácie, jazyk a údaj o prehliadači (user agent). Upozornenie na novú správu s vaším menom, organizáciou a textom dostáva poskytovateľ ako push oznámenie a cez Telegram.',
                'Komunikáciu s podporou: e-maily, ktoré nám pošlete, a naše odpovede.',
                'Otvorenie aplikácie: keď sa otvorí mobilná aplikácia (alebo keď používate webovú aplikáciu prihlásení), anonymne to započítame: deň, platformu (Android, iOS, web), verziu aplikácie, verziu systému (napr. Android 16), krajinu a to, či bol niekto prihlásený. Aby sa zariadenie za deň započítalo len raz, spojíme IP adresu a typ prehliadača s náhodným kľúčom, ktorý sa každý deň mení, a uložíme len výsledný hash SHA-256. IP adresu neukladáme, do zariadenia nič neukladáme a záznam nemožno spojiť s vami ani naprieč dňami.',
                'Hlásenia chýb: keď aplikácia spadne alebo narazí na neočakávanú chybu, pošle nám anonymný záznam: text chyby, miesto v kóde, stránku aplikácie bez parametrov, platformu, verziu aplikácie a verziu systému. Neukladáme, kto ste, vašu organizáciu ani IP adresu. E-maily, identifikátory a dlhé čísla z textu chyby automaticky odstraňujeme.',
                'Návštevu webu: návštevy verejného webu nesledujeme a písma aj všetko ostatné načítavame z vlastného servera, takže vašu IP adresu pri návšteve nevidí žiadna tretia strana.',
            ],
        },
        {
            h: 'Prečo údaje spracúvame a na akom základe',
            p: 'Účely a právne základy podľa čl. 6 GDPR:',
            items: [
                'Služba pre organizáciu: ako sprostredkovateľ na pokyn organizácie a na jej právnom základe, zvyčajne plnenie pracovnej zmluvy, zákonná povinnosť (napr. evidencia pracovného času) a oprávnený záujem na organizácii práce.',
                'Účet, prihlásenie a servisné e-maily (pozvánka, potvrdenie, obnova hesla): plnenie zmluvy, písm. b).',
                'Zabezpečenie, prevencia zneužitia (vrátane limitu pokusov o prihlásenie), záznam aktivít a oprava chýb: oprávnený záujem, písm. f).',
                'Spätná väzba, podpora a anonymné počítanie otvorení aplikácie: oprávnený záujem na zlepšovaní služby a na odpovedi na vaše otázky, písm. f).',
                'Voliteľné funkcie (push, Telegram, kalendár): na vašu žiadosť, keď ich zapnete. Kedykoľvek ich môžete vypnúť.',
                'Fakturácia, keď spustíme platené tarify: plnenie zmluvy a povinnosti podľa účtovných a daňových predpisov, písm. b) a c).',
            ],
            note: 'Údaje nepredávame a nepoužívame na reklamu ani na profilovanie. Žiadne automatizované rozhodnutia s právnymi účinkami (čl. 22 GDPR) neprijímame. Upozornenia na neskorý príchod a prehľady sú len informácie pre vedúcich, rozhodujú ľudia.',
        },
        {
            h: 'Kto vaše údaje uvidí',
            p: 'V rámci organizácie riadi prístup organizácia cez roly a oprávnenia. Predvolené pravidlá:',
            items: [
                'Kolegovia vidia vaše meno, rozpis, aktuálnu dochádzku a poznámky k odovzdávke.',
                'Hodinovú sadzbu vidíte vy a vedúci s oprávnením, kolegovia nie.',
                'Dokumenty a osobné číslo vidíte vy a ľudia nad vami s oprávnením k tímu alebo k výkazom.',
                'Poskytovateľ Shiftelly má technický prístup ku všetkým údajom. Používa ho len na prevádzku a zabezpečenie služby, na podporu na žiadosť organizácie a tam, kde to ukladá zákon.',
            ],
            note: 'Mimo organizácie údaje poskytujeme len sprostredkovateľom nižšie, alebo keď to ukladá zákon (napr. na žiadosť súdu alebo polície).',
        },
        {
            h: 'Sprostredkovatelia a ďalší príjemcovia',
            p: 'Shiftellu prevádzkujeme s týmito poskytovateľmi:',
            items: PROCESSORS.sk,
        },
        {
            h: 'Prenos mimo EÚ',
            p: TRANSFERS.sk,
        },
        {
            h: 'Voliteľné funkcie',
            p: 'Tieto funkcie zapínate sami:',
            items: [
                'Push oznámenia: po povolení v zariadení uložíme jeho token. Kategórie oznámení nastavíte v Nastaveniach. Odhlásením sa token z daného zariadenia odstráni.',
                'Telegram: prepojenie začína jednorazovým kódom platným 10 minút, ukladáme len jeho hash. Potom uložíme ID chatu a vaše používateľské meno v Telegrame. Bot posiela rovnaké správy ako push oznámenia vrátane celého textu tímových oznámení a vie vybaviť žiadosti, ak na to máte oprávnenie. Správy spracúva Telegram podľa svojich pravidiel. Odpojíte ho v Nastaveniach alebo príkazom /stop.',
                'Kalendár (ICS): odkaz obsahuje tajný náhodný kľúč. Kto ho pozná, uvidí vaše zverejnené zmeny (30 dní dozadu a 180 dní dopredu) a schválené voľno. Kalendár, do ktorého odkaz pridáte (Google, Apple, Outlook…), si údaje pravidelne sťahuje. Odkaz môžete kedykoľvek vymeniť alebo vypnúť.',
                'Biometrický zámok v mobilnej aplikácii: odtlačok prsta alebo tvár overuje len systém zariadenia, k nám sa nič nedostane.',
                'Ukážkové údaje: vymyslené osoby a zmeny, ktoré si majiteľ môže vložiť a jedným ťuknutím zmazať. Neobsahujú údaje skutočných ľudí.',
            ],
        },
        {
            h: 'Cookies a úložisko v zariadení',
            p: 'Reklamné ani analytické cookies a sledovacie nástroje nepoužívame. Aplikácia si do úložiska prehliadača (localStorage, v mobilnej aplikácii do úložiska aplikácie) ukladá len to, čo potrebuje na fungovanie: prihlásenie, jazyk, vzhľad a formát času, predvolené a nedávne pobočky, stav bočného panela a skrytých tipov, token push oznámení (aby sa dal pri odhlásení zrušiť) a nastavenie biometrického zámku. Tieto údaje zostávajú vo vašom zariadení a súhlas nevyžadujú. Prihlásenie zmažete odhlásením, zvyšok vymazaním údajov webu v prehliadači.',
        },
        {
            h: 'Ako dlho údaje uchovávame',
            p: 'Automatické mazanie po uplynutí určitej doby zatiaľ nemáme. Platí:',
            items: [
                'Pracovné údaje uchovávame, kým ich organizácia nezmaže alebo neodoberie člena. Dobu uchovávania určuje organizácia ako prevádzkovateľ.',
                'Odobratím člena alebo zmazaním vlastného účtu (Nastavenia → Zmazať účet) zmažeme profil, dochádzku, rozpis, voľno, žiadosti, mzdové údaje, dokumenty vrátane súborov, poznámky, spätnú väzbu, tokeny a prepojenie s Telegramom a kalendárom. Organizácia by si predtým mala stiahnuť výkazy, ktoré musí zo zákona uchovať.',
                'V zázname aktivít organizácie zostanú položky o vás aj s vaším menom (napr. „X opustil tím“) a oznámenia, ktoré ste napísali, zostanú bez autora. Zmiznú so zmazaním organizácie.',
                'Organizáciu zmažeme na žiadosť jej majiteľa, keď z nej odídu všetci členovia. Zmaže sa s ňou všetko, čo k nej patrí.',
                'E-maily podpory uchovávame po dobu potrebnú na vybavenie veci a na ochranu našich práv.',
                'Fakturačné doklady (po spustení platených taríf) uchovávame po dobu, ktorú ukladajú účtovné a daňové predpisy, najviac 10 rokov.',
                'Kódy pre Telegram platia 10 minút. Počítadlá neúspešných prihlásení zabúdame po jednom dni, záznam o odoslanom rannom prehľade po 7 dňoch. Denný kľúč na počítanie otvorení aplikácie mažeme nasledujúci deň, anonymné denné počty po 13 mesiacoch, hlásenia chýb po 90 dňoch.',
                'Zálohy databázy robí Supabase automaticky a drží ich obmedzený čas. Zmazané údaje z nich zmiznú, keď sa zálohy obmenia.',
            ],
        },
        {
            h: 'Zabezpečenie',
            p: 'Komunikácia je šifrovaná (HTTPS s HSTS) a uložené údaje šifruje poskytovateľ databázy. Každá organizácia vidí len svoje údaje a prístup v nej riadia roly. Stráži to priamo databáza (Row Level Security), nie len aplikácia. Heslá (najmenej 8 znakov) a kódy pre Telegram ukladáme len ako hash, dokumenty v neverejnom úložisku s krátkodobými odkazmi. Po opakovaných neúspešných pokusoch o prihlásenie sa prihlásenie na 15 minút zablokuje. Čas príchodu a odchodu určuje server. Push oznámenia odosiela len naša vlastná databáza, nikto zvonku. Web má prísnu bezpečnostnú politiku obsahu (CSP), zmeny v organizácii sa zapisujú do záznamu aktivít a správcovia si môžu v mobilnej aplikácii zapnúť biometrický zámok.',
            note: 'Ak dôjde k porušeniu ochrany údajov, oznámime ho bez zbytočného odkladu organizácii a v zákonnej lehote aj dozornému úradu (ÚOOÚ) a dotknutým osobám.',
        },
        {
            h: 'Vaše práva',
            p: 'Podľa GDPR máte právo:',
            items: [
                'na prístup a prenosnosť: v Nastaveniach si stiahnete svoje údaje vo formáte JSON (profil, dochádzka, rozpis, voľno, oznámenia a spätná väzba). Ostatné údaje vidíte v aplikácii, alebo vám ich na požiadanie pošleme;',
                'na opravu: používateľské meno, telefón a Telegram zmeníte v profile, zmenu mena si vyžiadate v aplikácii, ostatné opraví vaša organizácia alebo my;',
                'na vymazanie: účet zmažete sami v Nastaveniach. Posledný správca organizácie, v ktorej sú ďalší členovia, musí správu najprv odovzdať;',
                'na obmedzenie spracúvania a namietať spracúvanie na základe oprávneného záujmu;',
                'kedykoľvek vypnúť voliteľnú funkciu alebo odvolať súhlas bez vplyvu na skoršie spracúvanie;',
                'podať sťažnosť na Úrad pro ochranu osobních údajů (Pplk. Sochora 27, 170 00 Praha 7, www.uoou.cz), na Úrad na ochranu osobných údajov SR (www.dataprotection.gov.sk) alebo na dozorný úrad v krajine EÚ, kde žijete či pracujete.',
            ],
            note: `Žiadosti posielajte na ${PRIVACY_EMAIL}. Odpovieme do jedného mesiaca. Žiadosti o pracovné údaje vybavujeme spolu s vašou organizáciou.`,
        },
        {
            h: 'Deti',
            p: 'Shiftella nie je určená osobám mladším ako 15 rokov. Ak zistíme, že taký účet vznikol, zmažeme ho.',
        },
        {
            h: 'Zmeny zásad',
            p: 'Zásady upravíme, keď sa zmení služba alebo predpisy. Dátum účinnosti je hore. O podstatných zmenách vás vopred informujeme v aplikácii alebo e-mailom.',
        },
    ],
};

// --- Privacy Policy: Ukrainian -------------------------------------------------

const PRIVACY_UK: LegalContent = {
    title: 'Політика конфіденційності',
    updated: PRIVACY_UPDATED.uk,
    intro: `Ця політика пояснює, як Shiftella (${SERVICE_URL}, вебзастосунок і мобільний застосунок для планування змін та обліку робочого часу малих команд у Чехії) обробляє персональні дані: які саме, навіщо, хто їх бачить, як довго ми їх зберігаємо і які у вас права. Вона стосується працівників, керівників і власників організацій, що користуються Shiftella, а також відвідувачів сайту. Основною є чеська версія.`,
    sections: [
        {
            h: 'Хто ми і як з нами зв’язатися',
            p: `Shiftella надає ${OPERATOR.uk}. Сервіс поки що працює в безкоштовній бета-версії. З усіх питань щодо персональних даних пишіть на ${PRIVACY_EMAIL}. Інспектора із захисту даних ми не призначали, бо закон цього від нас не вимагає.`,
        },
        {
            h: 'Хто відповідає за дані: ваша організація чи ми',
            p: 'Організація (роботодавець, компанія, заклад), яка користується Shiftella, є контролером персональних даних своїх людей: вона вирішує, кого запросити, що про них вести і як довго. Щодо цих даних Shiftella є обробником відповідно до ст. 28 GDPR. Ми обробляємо їх лише за вказівками організації і лише для того, щоб надавати їй сервіс. Договір про обробку персональних даних розміщено на /dpa; організація укладає його, приймаючи Умови використання.',
            note: 'Контролером є ми щодо даних облікових записів, підписки, відгуків, підтримки та відвідувань сайту. Якщо ви працівник, із запитами щодо своїх робочих даних звертайтеся спершу до роботодавця. Якщо напишете нам, ми передамо запит і допоможемо його виконати.',
        },
        {
            h: 'Дані, які ми обробляємо для вашої організації',
            p: 'Залежно від того, якими функціями користується організація:',
            items: ORG_DATA.uk,
            note: 'Геолокацію (GPS) ми не збираємо — філію під час приходу ви обираєте самі. Час приходу та відходу записує сервер за своїм годинником, а не за годинником вашого пристрою. Початок зміни перенести не можна, а завершену зміну може змінити лише керівник. Кожну таку зміну фіксує журнал дій.',
        },
        {
            h: 'Дані про здоров’я',
            p: 'Санітарна книжка, типи відсутності як-от хвороба, лікар чи OČR, а також висновки про придатність до роботи можуть містити відомості про здоров’я. Організація може вести їх у Shiftella лише в обсязі, якого вимагає закон (напр. Трудовий кодекс Чехії чи закон про охорону громадського здоров’я), тобто на підставі ст. 6(1)(c) та ст. 9(2)(b) GDPR. Діагнозам і медичним висновкам у застосунку не місце.',
            note: 'Документи зберігаються в закритому сховищі. Їх бачать лише сам працівник і люди, яким це дозволила організація, а завантажуються вони за посиланнями, що діють 60 секунд. Видалення документа чи облікового запису видаляє й файл.',
        },
        {
            h: 'Дані, за які відповідаємо ми',
            p: 'Як контролер ми обробляємо:',
            items: [
                'Обліковий запис і вхід: e-mail, пароль (зберігається лише як хеш), час входу та технічні журнали постачальника бази даних, напр. IP-адресу і тип браузера, для безпеки. Невдалі спроби входу ми рахуємо за IP-адресою та ім’ям користувача; обидва значення зберігаються лише як хеш SHA-256.',
                'Організацію та підписку: назву організації, тариф і стан пробного періоду. Коли запрацюють платні тарифи — платіжне ім’я, e-mail, адресу, податковий номер і ідентифікатор клієнта в Stripe. Дані картки ви вводите безпосередньо на сторінці Stripe, ми їх не бачимо.',
                'Відгуки із застосунку: тип і текст повідомлення, чи можна з вами зв’язатися, сторінку застосунку (без параметрів), версію застосунку, мову та дані браузера (user agent). Сповіщення про нове повідомлення з вашим ім’ям, організацією і текстом постачальник отримує як push-сповіщення та через Telegram.',
                'Листування з підтримкою: листи, які ви нам надсилаєте, і наші відповіді.',
                'Відкриття застосунку: коли відкривається мобільний застосунок (або коли ви користуєтеся вебзастосунком, увійшовши в обліковий запис), ми анонімно це враховуємо: день, платформу (Android, iOS, веб), версію застосунку, версію системи (напр. Android 16), країну і те, чи був виконаний вхід. Щоб пристрій враховувався лише раз на день, ми поєднуємо IP-адресу і тип браузера з випадковим ключем, який змінюється щодня, і зберігаємо лише отриманий хеш SHA-256. IP-адресу ми не зберігаємо, на пристрій нічого не записуємо, і запис неможливо пов’язати з вами чи між днями.',
                'Звіти про помилки: коли застосунок аварійно завершується або натрапляє на неочікувану помилку, він надсилає нам анонімний запис: текст помилки, місце в коді, сторінку застосунку без параметрів, платформу, версію застосунку та версію системи. Ми не зберігаємо, хто ви, вашу організацію чи IP-адресу. Електронні адреси, ідентифікатори та довгі числа з тексту помилки видаляються автоматично.',
                'Відвідування сайту: відвідування публічного сайту ми не відстежуємо, а шрифти й усе інше завантажуємо з власного сервера, тож вашу IP-адресу під час відвідування не бачить жодна третя сторона.',
            ],
        },
        {
            h: 'Навіщо ми обробляємо дані і на якій підставі',
            p: 'Цілі та правові підстави за ст. 6 GDPR:',
            items: [
                'Сервіс для організації: як обробник, за вказівками організації та на її правовій підставі — зазвичай виконання трудового договору, юридичний обов’язок (напр. облік робочого часу) і її законний інтерес в організації роботи.',
                'Обліковий запис, вхід і службові листи (запрошення, підтвердження, відновлення пароля): виконання договору, п. (b).',
                'Безпека, запобігання зловживанням (зокрема ліміт спроб входу), журнал дій і виправлення помилок: законний інтерес, п. (f).',
                'Відгуки, підтримка та анонімний підрахунок відкриттів застосунку: законний інтерес у покращенні сервісу та відповідях вам, п. (f).',
                'Додаткові функції (push, Telegram, календар): на ваше прохання, коли ви їх вмикаєте. Вимкнути їх можна будь-коли.',
                'Виставлення рахунків, коли запрацюють платні тарифи: виконання договору та обов’язки за бухгалтерським і податковим законодавством, пп. (b) і (c).',
            ],
            note: 'Ми не продаємо дані і не використовуємо їх для реклами чи профілювання. Ми не ухвалюємо автоматизованих рішень з правовими наслідками (ст. 22 GDPR). Сповіщення про запізнення та аналітика — це лише інформація для керівників, рішення ухвалюють люди.',
        },
        {
            h: 'Хто бачить ваші дані',
            p: 'Усередині організації доступ визначає сама організація через ролі та дозволи. За замовчуванням:',
            items: [
                'Колеги бачать ваше ім’я, графік, поточну присутність і нотатки передачі зміни.',
                'Погодинну ставку бачите ви і керівники з дозволом, колеги — ні.',
                'Документи і табельний номер бачите ви і люди над вами з дозволом до команди чи табелів.',
                'Постачальник Shiftella має технічний доступ до всіх даних. Він використовує його лише для роботи й безпеки сервісу, для підтримки на прохання організації і там, де цього вимагає закон.',
            ],
            note: 'За межі організації ми передаємо дані лише постачальникам, наведеним нижче, або коли цього вимагає закон (напр. на запит суду чи поліції).',
        },
        {
            h: 'Обробники та інші одержувачі',
            p: 'Shiftella працює з такими постачальниками:',
            items: PROCESSORS.uk,
        },
        {
            h: 'Передавання за межі ЄС',
            p: TRANSFERS.uk,
        },
        {
            h: 'Додаткові функції',
            p: 'Ці функції ви вмикаєте самі:',
            items: [
                'Push-сповіщення: після дозволу на пристрої ми зберігаємо його токен. Категорії сповіщень налаштовуються в Налаштуваннях. Вихід з облікового запису видаляє токен цього пристрою.',
                'Telegram: підключення починається з одноразового коду, дійсного 10 хвилин; ми зберігаємо лише його хеш. Далі зберігаємо ID чату і ваше ім’я користувача в Telegram. Бот надсилає ті самі повідомлення, що й push-сповіщення, зокрема повний текст оголошень команди, і може розглядати запити, якщо у вас є такий дозвіл. Повідомлення Telegram обробляє за власними правилами. Відключити бота можна в Налаштуваннях або командою /stop.',
                'Календар (ICS): посилання містить секретний випадковий ключ. Хто його має, бачить ваші опубліковані зміни (30 днів назад і 180 днів уперед) та схвалені відгули. Календар, до якого ви додасте посилання (Google, Apple, Outlook…), регулярно завантажує дані. Посилання можна будь-коли замінити або вимкнути.',
                'Біометричне блокування в мобільному застосунку: відбиток пальця чи обличчя перевіряє лише система вашого пристрою, до нас нічого не потрапляє.',
                'Демонстраційні дані: вигадані люди та зміни, які власник може додати і видалити одним натисканням. Вони не містять даних реальних людей.',
            ],
        },
        {
            h: 'Cookies і сховище на пристрої',
            p: 'Ми не використовуємо рекламних чи аналітичних cookies і жодних інструментів стеження. Застосунок зберігає у сховищі браузера (localStorage, у мобільному застосунку — у сховищі застосунку) лише те, що потрібно для роботи: вхід, мову, тему і формат часу, типову та нещодавні філії, стан бічної панелі та прихованих підказок, push-токен (щоб видалити його під час виходу) і налаштування біометричного блокування. Ці дані залишаються на вашому пристрої і не потребують згоди. Вихід видаляє дані входу, решту — очищення даних сайту в браузері.',
        },
        {
            h: 'Як довго ми зберігаємо дані',
            p: 'Автоматичного видалення після певного строку поки немає. Діє таке:',
            items: [
                'Робочі дані зберігаються, доки організація їх не видалить або не вилучить учасника. Строк зберігання визначає організація як контролер.',
                'Коли учасника вилучають або він видаляє свій обліковий запис (Налаштування → Видалити обліковий запис), ми видаляємо профіль, облік часу, графік, відгули, запити, дані про оплату, документи разом із файлами, нотатки, відгуки, токени та підключення Telegram і календаря. Перед цим організації варто завантажити табелі, які вона мусить зберігати за законом.',
                'У журналі дій організації залишаються записи про вас разом з вашим ім’ям (напр. «X залишив команду»), а написані вами оголошення залишаються без автора. Вони зникають разом з організацією.',
                'Організацію ми видаляємо на прохання її власника, коли з неї вийдуть усі учасники. Разом з нею видаляється все, що їй належить.',
                'Листи підтримки зберігаємо стільки, скільки потрібно для вирішення питання та захисту наших прав.',
                'Платіжні документи (після запуску платних тарифів) зберігаємо стільки, скільки вимагає бухгалтерське і податкове законодавство, щонайбільше 10 років.',
                'Коди для Telegram діють 10 хвилин. Лічильники невдалих входів видаляються через добу, запис про надісланий ранковий огляд — через 7 днів. Щоденний ключ для підрахунку відкриттів застосунку ми видаляємо наступного дня, анонімні щоденні підсумки — через 13 місяців, звіти про помилки — через 90 днів.',
                'Резервні копії бази даних Supabase створює автоматично і зберігає обмежений час. Видалені дані зникають з них під час оновлення копій.',
            ],
        },
        {
            h: 'Безпека',
            p: 'З’єднання зашифровані (HTTPS з HSTS), а збережені дані шифрує постачальник бази даних. Кожна організація бачить лише свої дані, а доступ усередині неї визначають ролі. Це забезпечує сама база даних (Row Level Security), а не лише застосунок. Паролі (щонайменше 8 символів) та коди для Telegram зберігаються лише як хеші, документи — у закритому сховищі з короткочасними посиланнями. Після кількох невдалих спроб входу вхід блокується на 15 хвилин. Час приходу та відходу визначає сервер. Push-сповіщення може ініціювати лише наша власна база даних, а не хтось ззовні. Сайт має сувору політику безпеки вмісту (CSP), зміни в організації записуються в журнал дій, а адміністратори можуть увімкнути біометричне блокування в мобільному застосунку.',
            note: 'У разі порушення безпеки даних ми без зайвої затримки повідомимо організацію, а в строк, визначений законом, — також чеський орган захисту даних (ÚOOÚ) і осіб, яких це стосується.',
        },
        {
            h: 'Ваші права',
            p: 'Згідно з GDPR ви маєте право:',
            items: [
                'на доступ і перенесення: у Налаштуваннях можна завантажити свої дані у форматі JSON (профіль, облік часу, графік, відгули, сповіщення та відгуки). Інші дані ви бачите в застосунку, або ми надішлемо їх на запит;',
                'на виправлення: ім’я користувача, телефон і Telegram змінюються в профілі, зміну імені можна запросити в застосунку, решту виправить ваша організація або ми;',
                'на видалення: обліковий запис можна видалити самостійно в Налаштуваннях. Останній адміністратор організації, де є інші учасники, має спершу передати адміністрування;',
                'на обмеження обробки та заперечення проти обробки на підставі законного інтересу;',
                'будь-коли вимкнути додаткову функцію або відкликати згоду без впливу на попередню обробку;',
                'подати скаргу до Úřad pro ochranu osobních údajů (Pplk. Sochora 27, 170 00 Praha 7, www.uoou.cz) або до наглядового органу країни ЄС, де ви живете чи працюєте.',
            ],
            note: `Запити надсилайте на ${PRIVACY_EMAIL}. Ми відповімо протягом місяця. Запити щодо робочих даних ми виконуємо разом з вашою організацією.`,
        },
        {
            h: 'Діти',
            p: 'Shiftella не призначена для осіб, молодших 15 років. Якщо ми дізнаємося про такий обліковий запис, ми його видалимо.',
        },
        {
            h: 'Зміни політики',
            p: 'Ми оновлюємо цю політику, коли змінюється сервіс або законодавство. Дата набрання чинності вказана вгорі. Про суттєві зміни ми повідомимо заздалегідь у застосунку або електронною поштою.',
        },
    ],
};

// --- Account deletion (public page /delete-account) ----------------------------
// Google Play asks for a web page where people can request deletion of their
// account and data without the app installed. Keep it in step with the
// "How long we keep data" section of the Privacy Policy.

const DELETE_UPDATED: Record<LegalLang, string> = {
    cs: 'Aktualizováno 10. prosince 2026',
    en: 'Updated 10 December 2026',
    sk: 'Aktualizované 10. decembra 2026',
    uk: 'Оновлено 10 грудня 2026 року',
};

const DELETE_CS: LegalContent = {
    title: 'Smazání účtu a údajů',
    updated: DELETE_UPDATED.cs,
    intro: `Jak smazat svůj účet v aplikaci Shiftella (${SERVICE_URL}, provozovatel ${OPERATOR.cs}) a co se s vašimi údaji stane.`,
    sections: [
        {
            h: 'Smazání v aplikaci',
            p: 'Účet smažete sami, v mobilní aplikaci i na webu:',
            items: [
                `Přihlaste se v aplikaci nebo na ${SERVICE_URL}.`,
                'Otevřete Nastavení.',
                'Dole klepněte na Smazat účet a potvrďte.',
            ],
            note: 'Účet se smaže hned a nejde obnovit. Poslední admin organizace, ve které jsou další členové, musí nejdřív předat administrátorská práva.',
        },
        {
            h: 'Žádost e-mailem',
            p: `Nemůžete se přihlásit nebo nemáte aplikaci? Napište z e-mailu, se kterým jste registrováni, na ${PRIVACY_EMAIL} s předmětem „Smazání účtu“. Ověříme, že účet patří vám, a smažeme ho do 30 dnů.`,
        },
        {
            h: 'Co se smaže',
            p: 'Se smazáním účtu odstraníme:',
            items: [
                'profil (jméno, e-mail, uživatelské jméno, telefon, Telegram, role),',
                'docházku, rozpis směn, dovolené a absence, žádosti a mzdové údaje,',
                'dokumenty včetně souborů, poznámky a zpětnou vazbu,',
                'tokeny pro notifikace, propojení s Telegramem a odkaz na kalendář.',
            ],
        },
        {
            h: 'Co zůstane',
            p: 'Záznamy v protokolu změn organizace (např. „X opustil tým“) zůstávají s vaším jménem, dokud organizaci nesmaže její vlastník. Oznámení, která jste napsali, zůstanou bez autora. Zálohy databáze se přepisují a smazané údaje z nich zmizí nejpozději do 30 dnů.',
            note: 'Pokud v Shiftelle evidujete práci pro zaměstnavatele, výkazy, které musí ze zákona uchovávat, si zaměstnavatel stáhne před vaším odchodem. Více v Zásadách ochrany osobních údajů na /privacy.',
        },
    ],
};

const DELETE_EN: LegalContent = {
    title: 'Delete your account and data',
    updated: DELETE_UPDATED.en,
    intro: `How to delete your Shiftella account (${SERVICE_URL}, operated by ${OPERATOR.en}) and what happens to your data.`,
    sections: [
        {
            h: 'Delete it in the app',
            p: 'You can delete your account yourself, in the mobile app or on the web:',
            items: [
                `Sign in to the app or at ${SERVICE_URL}.`,
                'Open Settings.',
                'At the bottom, tap Delete account and confirm.',
            ],
            note: 'The account is deleted right away and cannot be restored. The last admin of an organization that still has other members must hand over admin rights first.',
        },
        {
            h: 'Ask by email',
            p: `Can't sign in or don't have the app? Email ${PRIVACY_EMAIL} from the address you registered with, subject "Delete my account". We check that the account is yours and delete it within 30 days.`,
        },
        {
            h: 'What is deleted',
            p: 'Deleting the account removes:',
            items: [
                'your profile (name, email, username, phone, Telegram, role),',
                'attendance, rota, time off and absences, requests and pay data,',
                'documents including the files, notes and feedback,',
                'push notification tokens, the Telegram link and the calendar link.',
            ],
        },
        {
            h: 'What is kept',
            p: 'Entries in the organization’s activity log (e.g. “X left the team”) keep your name until the organization’s owner deletes the organization. Announcements you wrote stay without an author. Database backups rotate, and deleted data is gone from them within 30 days at the latest.',
            note: 'If you record work for an employer in Shiftella, the employer downloads any timesheets it must keep by law before you leave. More in the Privacy Policy at /privacy.',
        },
    ],
};

const DELETE_SK: LegalContent = {
    title: 'Zmazanie účtu a údajov',
    updated: DELETE_UPDATED.sk,
    intro: `Ako zmazať svoj účet v aplikácii Shiftella (${SERVICE_URL}, poskytovateľ ${OPERATOR.sk}) a čo sa stane s vašimi údajmi.`,
    sections: [
        {
            h: 'Zmazanie v aplikácii',
            p: 'Účet zmažete sami, v mobilnej aplikácii aj na webe:',
            items: [
                `Prihláste sa v aplikácii alebo na ${SERVICE_URL}.`,
                'Otvorte Nastavenia.',
                'Dole ťuknite na Zmazať účet a potvrďte.',
            ],
            note: 'Účet sa zmaže hneď a nedá sa obnoviť. Posledný admin organizácie, v ktorej sú ďalší členovia, musí najprv odovzdať administrátorské práva.',
        },
        {
            h: 'Žiadosť e-mailom',
            p: `Nemôžete sa prihlásiť alebo nemáte aplikáciu? Napíšte z e-mailu, s ktorým ste registrovaní, na ${PRIVACY_EMAIL} s predmetom „Zmazanie účtu“. Overíme, že účet patrí vám, a zmažeme ho do 30 dní.`,
        },
        {
            h: 'Čo sa zmaže',
            p: 'So zmazaním účtu odstránime:',
            items: [
                'profil (meno, e-mail, používateľské meno, telefón, Telegram, rola),',
                'dochádzku, rozpis zmien, dovolenky a absencie, žiadosti a mzdové údaje,',
                'dokumenty vrátane súborov, poznámky a spätnú väzbu,',
                'tokeny pre notifikácie, prepojenie s Telegramom a odkaz na kalendár.',
            ],
        },
        {
            h: 'Čo zostane',
            p: 'Záznamy v protokole zmien organizácie (napr. „X opustil tím“) zostávajú s vaším menom, kým organizáciu nezmaže jej vlastník. Oznámenia, ktoré ste napísali, zostanú bez autora. Zálohy databázy sa prepisujú a zmazané údaje z nich zmiznú najneskôr do 30 dní.',
            note: 'Ak v Shiftelle evidujete prácu pre zamestnávateľa, výkazy, ktoré musí zo zákona uchovávať, si zamestnávateľ stiahne pred vaším odchodom. Viac v Zásadách ochrany osobných údajov na /privacy.',
        },
    ],
};

const DELETE_UK: LegalContent = {
    title: 'Видалення облікового запису і даних',
    updated: DELETE_UPDATED.uk,
    intro: `Як видалити свій обліковий запис у Shiftella (${SERVICE_URL}, оператор ${OPERATOR.uk}) і що станеться з вашими даними.`,
    sections: [
        {
            h: 'Видалення в застосунку',
            p: 'Обліковий запис можна видалити самостійно, у мобільному застосунку або на сайті:',
            items: [
                `Увійдіть у застосунок або на ${SERVICE_URL}.`,
                'Відкрийте Налаштування.',
                'Унизу натисніть «Видалити обліковий запис» і підтвердьте.',
            ],
            note: 'Обліковий запис видаляється одразу, відновити його не можна. Останній адміністратор організації, у якій є інші учасники, спершу має передати права адміністратора.',
        },
        {
            h: 'Запит електронною поштою',
            p: `Не можете увійти або не маєте застосунку? Напишіть з адреси, з якою реєструвалися, на ${PRIVACY_EMAIL} з темою «Видалення облікового запису». Ми перевіримо, що запис належить вам, і видалимо його протягом 30 днів.`,
        },
        {
            h: 'Що видаляється',
            p: 'Разом з обліковим записом ми видаляємо:',
            items: [
                'профіль (ім’я, e-mail, ім’я користувача, телефон, Telegram, роль),',
                'облік робочого часу, графік змін, відпустки й відсутності, запити та дані про оплату,',
                'документи разом із файлами, нотатки та відгуки,',
                'токени сповіщень, прив’язку Telegram і посилання на календар.',
            ],
        },
        {
            h: 'Що залишається',
            p: 'Записи в журналі змін організації (наприклад, «X залишив команду») зберігають ваше ім’я, доки власник не видалить організацію. Оголошення, які ви написали, залишаються без автора. Резервні копії бази даних перезаписуються, і видалені дані зникають з них не пізніше ніж за 30 днів.',
            note: 'Якщо ви ведете в Shiftella облік роботи для роботодавця, табелі, які він має зберігати за законом, роботодавець завантажує до вашого відходу. Докладніше в Політиці конфіденційності на /privacy.',
        },
    ],
};

// --- Terms of Service (public page /terms) ------------------------------------
// The general terms plus the paid-subscription terms (plans, trial, payment,
// renewal, plan changes, cancellation, refunds, failed payments, price changes,
// invoices, free beta). Kept in step with docs/billing.md, docs/free-beta.md
// and billing/plans.ts. The service is B2B: the customer is the business behind
// an organization.
//
// The intro names the operator through TERMS_OPERATOR (see @shared/business).
// While the operator is not a VAT payer, the "Prices and VAT" section must keep
// saying so; if that changes, rewrite it (prices excl. VAT).

const TERMS_UPDATED: Record<LegalLang, string> = {
    cs: 'Naposledy aktualizováno: 15. prosince 2026',
    en: 'Last updated: 15 December 2026',
    sk: 'Naposledy aktualizované: 15. decembra 2026',
    uk: 'Останнє оновлення: 15 грудня 2026 року',
};

const FREE = LIMITS.free;
const TEAM = LIMITS.team;

const TERMS_CS: LegalContent = {
    title: 'Podmínky použití',
    updated: TERMS_UPDATED.cs,
    intro: `Tyto podmínky upravují používání Shiftelly (${SERVICE_URL}) a placené předplatné. Jde o smlouvu mezi provozovatelem Shiftelly („my“) a organizací, která si Shiftellu založí („zákazník“), a platí pro každého, kdo aplikaci používá. ${TERMS_OPERATOR.cs} Používáním aplikace s podmínkami souhlasíte. Závazná je česká verze, ostatní jazyky jsou překlady.`,
    sections: [
        { h: 'Služba', p: 'Shiftella je webová a mobilní aplikace pro plánování směn a evidenci docházky, volna a výkazů malých týmů. Poskytujeme ji „tak, jak je“, s funkcemi tarifu, který organizace má.' },
        { h: 'Pro koho je služba', p: 'Shiftella je služba pro firmy a podnikatele, ne pro spotřebitele. Založením organizace potvrzujete, že jednáte za podnik nebo v rámci svého podnikání a smíte za něj tyto podmínky přijmout. Zaměstnanci a další lidé, které organizace pozve, používají Shiftellu v rámci její organizace a nic neplatí.' },
        { h: 'Účty', p: 'Odpovídáte za bezpečnost svých přihlašovacích údajů a za správnost zadaných informací. Účet nesdílejte.' },
        { h: 'Přijatelné použití', p: 'Nezneužívejte službu, nepokoušejte se o neoprávněný přístup, nenarušujte její provoz a nepoužívejte ji v rozporu se zákony či pravidly zaměstnavatele.' },
        {
            h: 'Tarify',
            p: 'Shiftella má tři tarify. Co který obsahuje, najdete v ceníku na webu (shiftella.app, část Ceník) a v aplikaci na stránce Předplatné.',
            items: [
                `Free: zdarma, až ${FREE.members} lidí a ${FREE.locations} aktivní pobočka, základní funkce (docházka, rozpis, přehled odpracovaných hodin, žádosti, oznámení, dostupnost, push notifikace).`,
                `Team: základní cena za celou organizaci zahrnuje až ${TEAM_INCLUDED_MEMBERS} lidí, za každého dalšího člena se platí příplatek. Nejvýš ${TEAM.locations} aktivní pobočky.`,
                `Business: cena za každého člena organizace, bez limitu lidí a poboček. Účtuje se nejméně ${BUSINESS_MIN_SEATS} členů.`,
            ],
            note: 'Předplatné platí vždy pro jednu organizaci. Kupuje a spravuje ho jen hlavní admin organizace, a to na webu. V mobilních aplikacích se předplatné neprodává.',
        },
        { h: 'Zkušební doba', p: `Každá nová organizace dostane ${TRIAL_DAYS} dní tarifu Business zdarma, bez zadání karty. Po jejím konci přejde automaticky na Free a nic se neúčtuje. Nic se nesmaže: co je nad limity Free (lidé, pobočky, data placených funkcí), zůstane, ale půjde jen číst, dokud si neobjednáte placený tarif. Objednáte-li placený tarif, když ze zkušební doby zbývají víc než 2 dny, zbytek vám zůstane a platit začnete až po jejím konci.` },
        { h: 'Ceny a DPH', p: 'Aktuální ceny jsou v ceníku na webu a v aplikaci na stránce Předplatné, kde je vždy uvidíte před objednáním. Platí cena zobrazená při objednání. Ceny jsou v korunách, zákazníkům mimo Česko je můžeme nabídnout v eurech. Provozovatel není plátcem DPH, ceny jsou proto konečné a DPH se k nim nepřipočítává.' },
        { h: 'Platba a automatické obnovení', p: 'Předplatné se platí za organizaci předem, měsíčně nebo ročně, platební kartou přes Stripe (Stripe Payments Europe, Ltd.). Údaje o kartě zadáváte přímo u Stripe, my je nevidíme. Na konci každého období se předplatné samo obnoví a Stripe strhne platbu na další období, dokud předplatné nezrušíte. Roční předplatné se platí za celý rok najednou.' },
        { h: 'Team a Business: počet členů', p: `U tarifu Team se účtuje každý člen nad ${TEAM_INCLUDED_MEMBERS} zahrnutých v základní ceně, u tarifu Business počet členů organizace, nejméně ${BUSINESS_MIN_SEATS}. Počet se mění s týmem: přidáte-li člena (počítá se od pozvání), cena vzroste, odeberete-li ho, klesne. U měsíčního předplatného se rozdíl za zbytek období projeví na další faktuře. U ročního se přidaní členové doúčtují hned a za odebrané vznikne kredit na další platby.` },
        {
            h: 'Změna tarifu',
            p: 'Tarif i období (měsíčně, nebo ročně) změníte v aplikaci na stránce Předplatné. Před potvrzením uvidíte novou cenu a zda platíte hned, nebo dostanete kredit.',
            items: [
                'Přechod na vyšší tarif (Team → Business) nebo z měsíčního na roční: poměrný rozdíl za zbytek období zaplatíte hned.',
                'Přechod na nižší tarif (Business → Team): nevyčerpaná část ceny se odečte z další faktury jako kredit.',
                'Změnou období začne hned nové zúčtovací období. Při přechodu z ročního na měsíční zůstane nevyčerpaná část roku jako kredit na další platby.',
                `Na Team lze přejít, jen když organizace splňuje jeho limit poboček (nejvýš ${TEAM.locations} aktivní pobočky).`,
            ],
            note: 'Poměrné částky počítá Stripe podle doby, která z období zbývá. Během zkušební doby se při změně nic neplatí.',
        },
        { h: 'Zrušení předplatného', p: 'Předplatné zrušíte kdykoli v aplikaci (Předplatné → Přejít na Free) nebo v zákaznickém portálu Stripe (Spravovat platby). Zrušení platí ke konci zaplaceného období: do té doby vše funguje a zrušení můžete vzít zpět. Pak organizace přejde na Free se stejnými pravidly jako po zkušební době: nic se nesmaže a co je nad limity Free, jde jen číst.' },
        {
            h: 'Vrácení peněz',
            p: 'Za běžící období peníze nevracíme, ani při zrušení nebo přechodu na nižší tarif, ledaže to vyžaduje zákon. Kredity ze změny tarifu nebo počtu členů se odečítají z dalších plateb.',
            note: `Shiftella je určena podnikatelům, proto se na ni právo spotřebitele odstoupit od smlouvy do 14 dnů obvykle nevztahuje. Pokud by předplatné přesto objednal spotřebitel (člověk, který nejedná v rámci svého podnikání), může od smlouvy odstoupit bez udání důvodu do 14 dnů od objednání, stačí e-mail na ${SUPPORT_EMAIL}. Peníze vrátíme do 14 dnů stejným způsobem, jakým byly zaplaceny. Pokud jste požádali, aby služba začala hned, a už jste ji používali, vrátíme cenu sníženou o poměrnou část za dobu do odstoupení.`,
        },
        { h: 'Neúspěšná platba', p: 'Když se platba nepovede, Stripe ji několikrát zopakuje. Mezitím má předplatné stav „Platba selhala“, tarif dál funguje a v zákaznickém portálu můžete změnit kartu. Pokud se platbu nepodaří získat ani opakovaně, předplatné skončí a organizace přejde na Free. Nic se nesmaže: co je nad limity Free, jde jen číst, dokud si znovu neobjednáte placený tarif.' },
        { h: 'Změny cen', p: 'Ceny můžeme změnit. Změnu oznámíme nejméně 30 dní předem e-mailem hlavnímu adminovi organizace. Nová cena platí od prvního zúčtovacího období, které začne po uplynutí této lhůty, běžící období se nemění. Pokud s novou cenou nesouhlasíte, předplatné do té doby zrušte.' },
        { h: 'Faktury', p: 'Doklad o každé platbě vám přijde e-mailem a všechny doklady najdete v zákaznickém portálu Stripe (Spravovat platby). Tam také upravíte fakturační údaje (jméno nebo název firmy, adresu, DIČ).' },
        { h: 'Bezplatná beta', p: `Dokud běží bezplatná beta, mají všechny organizace zdarma tarif Business bez limitů a nic se nedá koupit. Zkušební doba ani ceník se během bety neuplatní. Konec bety oznámíme předem v aplikaci a e-mailem. Organizace založené během bety pak dostanou novou ${TRIAL_DAYS}denní zkušební dobu a platit začnou, jen pokud si placený tarif samy objednají. Tarif, který jsme organizaci poskytli zdarma (např. jako poděkování prvním zákazníkům), platí za podmínek, které jsme jí sdělili.` },
        { h: 'Vaše odpovědnost za údaje', p: 'Pokud vytvoříte organizaci a pozvete členy, vystupujete jako správce jejich osobních údajů (jména, směny, místa). Odpovídáte za právní základ jejich zpracování, za informování svého týmu o způsobu použití a za vyřízení žádostí subjektů údajů. Aplikaci nesmíte používat ke zpracování osobních údajů v rozporu se zákonem.', note: 'Zpracování osobních údajů vašich lidí upravuje Smlouva o zpracování osobních údajů na /dpa. Je součástí těchto podmínek a organizace ji uzavírá jejich přijetím.' },
        { h: 'Přesnost výkazů', p: 'Záznamy odrážejí data o začátku/konci směny zadaná v aplikaci. Pro mzdové či právní účely si je ověřte u zaměstnavatele; nejsme stranou vašeho pracovního poměru.' },
        { h: 'Dostupnost', p: 'Usilujeme o spolehlivý provoz, ale nezaručujeme nepřerušovanou či bezchybnou dostupnost a můžeme funkce měnit či pozastavit.' },
        { h: 'Odpovědnost', p: 'V maximálním rozsahu povoleném zákonem je aplikace poskytována bez záruk a neneseme odpovědnost za nepřímé či následné škody vzniklé jejím používáním.' },
        { h: 'Změny', p: 'Aplikaci i tyto podmínky můžeme aktualizovat. O podstatných změnách vás předem informujeme v aplikaci nebo e-mailem, změny cen se řídí částí Změny cen. Pokračujícím používáním po změnách vyjadřujete souhlas s aktualizovaným zněním.' },
        { h: 'Rozhodné právo a spory', p: 'Tyto podmínky a smlouvy uzavřené podle nich se řídí právem České republiky. Při sporu nám nejdřív napište, zkusíme se dohodnout. Jinak spor rozhodnou příslušné soudy České republiky. Spotřebitel si zachovává ochranu, kterou mu dávají závazné předpisy státu, kde žije, a může využít i mimosoudní řešení sporu u České obchodní inspekce (www.coi.cz).' },
        { h: 'Kontakt', p: `Dotazy k podmínkám? Napište na ${SUPPORT_EMAIL}.` },
    ],
};

const TERMS_EN: LegalContent = {
    title: 'Terms of Service',
    updated: TERMS_UPDATED.en,
    intro: `These Terms govern the use of Shiftella (${SERVICE_URL}) and its paid subscriptions. They are an agreement between the operator of Shiftella (“we”) and the organization that sets up Shiftella (“the customer”), and they apply to everyone who uses the app. ${TERMS_OPERATOR.en} By using the app you agree to these Terms. The Czech version is the binding one; the others are translations.`,
    sections: [
        { h: 'The service', p: 'Shiftella is a web and mobile app for shift planning, attendance, time off and timesheets for small teams. It is provided “as is”, with the features of the organization’s plan.' },
        { h: 'Who it is for', p: 'Shiftella is a service for businesses and the self-employed, not for consumers. By creating an organization you confirm that you act for a business or within your own business and may accept these Terms on its behalf. Employees and others the organization invites use Shiftella as part of that organization and pay nothing.' },
        { h: 'Accounts', p: 'You are responsible for keeping your login credentials secure and for the accuracy of the information you provide. Do not share your account.' },
        { h: 'Acceptable use', p: 'Do not misuse the service, attempt unauthorized access, disrupt its operation, or use it to break any applicable law or your employer’s policies.' },
        {
            h: 'Plans',
            p: 'Shiftella has three plans. What each includes is in the price list on the website (the Pricing section at shiftella.app) and on the Billing page in the app.',
            items: [
                `Free: no charge, up to ${FREE.members} people and ${FREE.locations} active location, core features (clock in/out, rota, hours overview, requests, announcements, availability, push notifications).`,
                `Team: a base price for the whole organization that covers up to ${TEAM_INCLUDED_MEMBERS} people, plus a surcharge for each further member. At most ${TEAM.locations} active locations.`,
                `Business: a price per member of the organization, no limit on people or locations. At least ${BUSINESS_MIN_SEATS} members are billed.`,
            ],
            note: 'A subscription is always for one organization. Only the organization’s Head Admin can buy and manage it, on the web. The mobile apps don’t sell subscriptions.',
        },
        { h: 'Free trial', p: `Every new organization gets ${TRIAL_DAYS} days of Business for free, with no card. When the trial ends, it moves to Free automatically and nothing is charged. Nothing is deleted: whatever is above the Free limits (people, locations, data from paid features) stays, but read-only until you order a paid plan. If you order a paid plan with more than 2 days of the trial left, you keep the rest of the trial and start paying only after it ends.` },
        { h: 'Prices and VAT', p: 'Current prices are in the price list on the website and on the Billing page in the app, where you always see them before ordering. The price shown when you order applies. Prices are in Czech koruna; customers outside the Czech Republic may be offered them in euros. The operator is not registered for VAT, so prices are final and no VAT is added.' },
        { h: 'Payment and automatic renewal', p: 'A subscription is paid per organization, in advance, monthly or yearly, by card through Stripe (Stripe Payments Europe, Ltd.). You enter card details directly at Stripe; we never see them. At the end of each period the subscription renews automatically and Stripe charges the next period, until you cancel. A yearly subscription is paid for the whole year at once.' },
        { h: 'Team and Business: number of members', p: `Team bills each member above the ${TEAM_INCLUDED_MEMBERS} included in its base price; Business bills the number of members in the organization, at least ${BUSINESS_MIN_SEATS}. The number follows your team: add a member (counted from the invitation) and the price goes up; remove one and it goes down. On a monthly subscription the difference for the rest of the period shows on the next invoice. On a yearly one, added members are charged at once and removed members leave a credit for later payments.` },
        {
            h: 'Changing plans',
            p: 'You change the plan and the billing period (monthly or yearly) on the Billing page in the app. Before you confirm, you see the new price and whether you pay now or get a credit.',
            items: [
                'Upgrade (Team → Business) or monthly → yearly: you pay the prorated difference for the rest of the period at once.',
                'Downgrade (Business → Team): the unused part of the price is credited against the next invoice.',
                'Changing the billing period starts a new period right away. Moving from yearly to monthly leaves the unused part of the year as a credit for later payments.',
                `You can move to Team only if the organization fits its location limit (at most ${TEAM.locations} active locations).`,
            ],
            note: 'Stripe calculates the prorated amounts from the time left in the period. Changes during the trial cost nothing.',
        },
        { h: 'Cancelling', p: 'You can cancel at any time in the app (Billing → Switch to Free) or in the Stripe customer portal (Manage billing). Cancellation takes effect at the end of the paid period: until then everything works and you can undo it. After that the organization is on Free with the same rules as after the trial: nothing is deleted, and whatever is above the Free limits is read-only.' },
        {
            h: 'Refunds',
            p: 'We don’t refund the current period, including when you cancel or downgrade, unless the law requires it. Credits from plan or member changes are deducted from later payments.',
            note: `Shiftella is meant for businesses, so the consumer’s 14-day right of withdrawal generally does not apply. If a consumer (a person not acting for their business) does order a subscription, they may withdraw without giving a reason within 14 days of ordering, by emailing ${SUPPORT_EMAIL}. We refund the payment within 14 days, the same way it was paid. If you asked for the service to start straight away and have already used it, we refund the price less a proportionate part for the time until withdrawal.`,
        },
        { h: 'Failed payments', p: 'If a payment fails, Stripe retries it several times. Meanwhile the subscription shows “Payment failed”, the plan keeps working and you can update your card in the customer portal. If the payment still doesn’t go through, the subscription ends and the organization moves to Free. Nothing is deleted: whatever is above the Free limits is read-only until you order a paid plan again.' },
        { h: 'Price changes', p: 'We may change prices. We announce a change at least 30 days in advance by email to the organization’s Head Admin. The new price applies from the first billing period that starts after this notice; the current period is not affected. If you don’t agree with the new price, cancel before it applies.' },
        { h: 'Invoices', p: 'You get a receipt for every payment by email, and you find all of them in the Stripe customer portal (Manage billing). There you can also edit your billing details (name or company name, address, tax ID).' },
        { h: 'Free beta', p: `While the free beta runs, every organization gets Business for free with no limits, and nothing can be bought. The trial and the price list don’t apply during the beta. We announce the end of the beta in advance, in the app and by email. Organizations created during the beta then get a fresh ${TRIAL_DAYS}-day trial and pay only if they order a paid plan themselves. A plan we have given an organization for free (e.g. as thanks to early customers) applies on the terms we told it.` },
        { h: 'Your data responsibilities', p: 'If you create an organization and invite members, you act as the data controller for their personal data (names, shifts, locations). You are responsible for having a lawful basis to process it, for informing your team how it is used, and for handling their data-subject requests. You must not use the app to process personal data unlawfully.', note: 'The processing of your people’s personal data is governed by the Data Processing Agreement at /dpa. It is part of these Terms, and the organization concludes it by accepting them.' },
        { h: 'Timesheet accuracy', p: 'Records reflect the clock-in/out data entered in the app. For payroll or legal purposes, verify records with your employer; we are not a party to your employment.' },
        { h: 'Availability', p: 'We aim for reliable service but do not guarantee uninterrupted or error-free availability, and may change or suspend features.' },
        { h: 'Liability', p: 'To the maximum extent permitted by law, the app is provided without warranties and we are not liable for indirect or consequential damages arising from its use.' },
        { h: 'Changes', p: 'We may update the app and these Terms. We tell you about significant changes in advance, in the app or by email; price changes follow the Price changes section. Continued use after changes means you accept the updated Terms.' },
        { h: 'Governing law and disputes', p: 'These Terms and the contracts made under them are governed by Czech law. If there is a dispute, write to us first and we will try to agree. Otherwise the competent Czech courts decide. A consumer keeps the protection of the mandatory rules of the country where they live and may also use out-of-court dispute resolution at the Czech Trade Inspection Authority (ČOI, www.coi.cz).' },
        { h: 'Contact', p: `Questions about these Terms? Email ${SUPPORT_EMAIL}.` },
    ],
};

// Slovak: "poskytovateľ" is the service operator ("prevádzkovateľ" means the GDPR controller).
const TERMS_SK: LegalContent = {
    title: 'Podmienky používania',
    updated: TERMS_UPDATED.sk,
    intro: `Tieto podmienky upravujú používanie Shiftelly (${SERVICE_URL}) a platené predplatné. Ide o zmluvu medzi poskytovateľom Shiftelly („my“) a organizáciou, ktorá si Shiftellu založí („zákazník“), a platia pre každého, kto aplikáciu používa. ${TERMS_OPERATOR.sk} Používaním aplikácie s podmienkami súhlasíte. Záväzná je česká verzia, ostatné jazyky sú preklady.`,
    sections: [
        { h: 'Služba', p: 'Shiftella je webová a mobilná aplikácia na plánovanie zmien a evidenciu dochádzky, voľna a výkazov malých tímov. Poskytujeme ju „tak, ako je“, s funkciami tarifu, ktorý organizácia má.' },
        { h: 'Pre koho je služba', p: 'Shiftella je služba pre firmy a podnikateľov, nie pre spotrebiteľov. Založením organizácie potvrdzujete, že konáte za podnik alebo v rámci svojho podnikania a smiete zaň tieto podmienky prijať. Zamestnanci a ďalší ľudia, ktorých organizácia pozve, používajú Shiftellu v rámci jej organizácie a nič neplatia.' },
        { h: 'Účty', p: 'Zodpovedáte za bezpečnosť svojich prihlasovacích údajov a za správnosť zadaných informácií. Účet nezdieľajte.' },
        { h: 'Prijateľné použitie', p: 'Nezneužívajte službu, nepokúšajte sa o neoprávnený prístup, nenarúšajte jej prevádzku a nepoužívajte ju v rozpore so zákonmi či pravidlami zamestnávateľa.' },
        {
            h: 'Tarify',
            p: 'Shiftella má tri tarify. Čo ktorý obsahuje, nájdete v cenníku na webe (shiftella.app, časť Cenník) a v aplikácii na stránke Predplatné.',
            items: [
                `Free: zadarmo, najviac ${FREE.members} ľudí a ${FREE.locations} aktívna pobočka, základné funkcie (dochádzka, rozpis, prehľad odpracovaných hodín, žiadosti, oznámenia, dostupnosť, push notifikácie).`,
                `Team: základná cena za celú organizáciu zahŕňa najviac ${TEAM_INCLUDED_MEMBERS} ľudí, za každého ďalšieho člena sa platí príplatok. Najviac ${TEAM.locations} aktívne pobočky.`,
                `Business: cena za každého člena organizácie, bez limitu ľudí a pobočiek. Účtuje sa najmenej ${BUSINESS_MIN_SEATS} členov.`,
            ],
            note: 'Predplatné platí vždy pre jednu organizáciu. Kupuje a spravuje ho len hlavný admin organizácie, a to na webe. V mobilných aplikáciách sa predplatné nepredáva.',
        },
        { h: 'Skúšobná doba', p: `Každá nová organizácia dostane ${TRIAL_DAYS} dní tarifu Business zadarmo, bez zadania karty. Po jej konci prejde automaticky na Free a nič sa neúčtuje. Nič sa nezmaže: čo je nad limitmi Free (ľudia, pobočky, údaje platených funkcií), zostane, ale bude sa dať len čítať, kým si neobjednáte platený tarif. Ak si objednáte platený tarif, keď zo skúšobnej doby zostávajú viac ako 2 dni, zvyšok vám zostane a platiť začnete až po jej konci.` },
        { h: 'Ceny a DPH', p: 'Aktuálne ceny sú v cenníku na webe a v aplikácii na stránke Predplatné, kde ich vždy uvidíte pred objednaním. Platí cena zobrazená pri objednaní. Ceny sú v českých korunách, zákazníkom mimo Česka ich môžeme ponúknuť v eurách. Poskytovateľ nie je platiteľom DPH, ceny sú preto konečné a DPH sa k nim nepripočítava.' },
        { h: 'Platba a automatické obnovenie', p: 'Predplatné sa platí za organizáciu vopred, mesačne alebo ročne, platobnou kartou cez Stripe (Stripe Payments Europe, Ltd.). Údaje o karte zadávate priamo v Stripe, my ich nevidíme. Na konci každého obdobia sa predplatné samo obnoví a Stripe strhne platbu na ďalšie obdobie, kým predplatné nezrušíte. Ročné predplatné sa platí za celý rok naraz.' },
        { h: 'Team a Business: počet členov', p: `Pri tarife Team sa účtuje každý člen nad ${TEAM_INCLUDED_MEMBERS} zahrnutých v základnej cene, pri tarife Business počet členov organizácie, najmenej ${BUSINESS_MIN_SEATS}. Počet sa mení s tímom: ak pridáte člena (počíta sa od pozvania), cena stúpne, ak ho odoberiete, klesne. Pri mesačnom predplatnom sa rozdiel za zvyšok obdobia prejaví na ďalšej faktúre. Pri ročnom sa pridaní členovia doúčtujú hneď a za odobratých vznikne kredit na ďalšie platby.` },
        {
            h: 'Zmena tarifu',
            p: 'Tarif aj obdobie (mesačne, alebo ročne) zmeníte v aplikácii na stránke Predplatné. Pred potvrdením uvidíte novú cenu a či platíte hneď, alebo dostanete kredit.',
            items: [
                'Prechod na vyšší tarif (Team → Business) alebo z mesačného na ročné: pomerný rozdiel za zvyšok obdobia zaplatíte hneď.',
                'Prechod na nižší tarif (Business → Team): nevyčerpaná časť ceny sa odpočíta z ďalšej faktúry ako kredit.',
                'Zmenou obdobia sa hneď začne nové zúčtovacie obdobie. Pri prechode z ročného na mesačné zostane nevyčerpaná časť roka ako kredit na ďalšie platby.',
                `Na Team možno prejsť, len keď organizácia spĺňa jeho limit pobočiek (najviac ${TEAM.locations} aktívne pobočky).`,
            ],
            note: 'Pomerné sumy počíta Stripe podľa času, ktorý z obdobia zostáva. Počas skúšobnej doby sa pri zmene nič neplatí.',
        },
        { h: 'Zrušenie predplatného', p: 'Predplatné zrušíte kedykoľvek v aplikácii (Predplatné → Prejsť na Free) alebo v zákazníckom portáli Stripe (Spravovať platby). Zrušenie platí ku koncu zaplateného obdobia: dovtedy všetko funguje a zrušenie môžete vziať späť. Potom organizácia prejde na Free s rovnakými pravidlami ako po skúšobnej dobe: nič sa nezmaže a čo je nad limitmi Free, sa dá len čítať.' },
        {
            h: 'Vrátenie peňazí',
            p: 'Za bežiace obdobie peniaze nevraciame, ani pri zrušení alebo prechode na nižší tarif, pokiaľ to nevyžaduje zákon. Kredity zo zmeny tarifu alebo počtu členov sa odpočítavajú z ďalších platieb.',
            note: `Shiftella je určená podnikateľom, preto sa na ňu právo spotrebiteľa odstúpiť od zmluvy do 14 dní zvyčajne nevzťahuje. Ak by predplatné napriek tomu objednal spotrebiteľ (človek, ktorý nekoná v rámci svojho podnikania), môže od zmluvy odstúpiť bez udania dôvodu do 14 dní od objednania, stačí e-mail na ${SUPPORT_EMAIL}. Peniaze vrátime do 14 dní rovnakým spôsobom, akým boli zaplatené. Ak ste požiadali, aby sa služba začala hneď, a už ste ju používali, vrátime cenu zníženú o pomernú časť za čas do odstúpenia.`,
        },
        { h: 'Neúspešná platba', p: 'Keď platba neprejde, Stripe ju niekoľkokrát zopakuje. Medzitým má predplatné stav „Platba zlyhala“, tarif ďalej funguje a v zákazníckom portáli môžete zmeniť kartu. Ak sa platbu nepodarí získať ani opakovane, predplatné skončí a organizácia prejde na Free. Nič sa nezmaže: čo je nad limitmi Free, sa dá len čítať, kým si znova neobjednáte platený tarif.' },
        { h: 'Zmeny cien', p: 'Ceny môžeme zmeniť. Zmenu oznámime najmenej 30 dní vopred e-mailom hlavnému adminovi organizácie. Nová cena platí od prvého zúčtovacieho obdobia, ktoré začne po uplynutí tejto lehoty, bežiace obdobie sa nemení. Ak s novou cenou nesúhlasíte, predplatné dovtedy zrušte.' },
        { h: 'Faktúry', p: 'Doklad o každej platbe vám príde e-mailom a všetky doklady nájdete v zákazníckom portáli Stripe (Spravovať platby). Tam tiež upravíte fakturačné údaje (meno alebo názov firmy, adresu, DIČ).' },
        { h: 'Bezplatná beta', p: `Kým beží bezplatná beta, majú všetky organizácie zadarmo tarif Business bez limitov a nič sa nedá kúpiť. Skúšobná doba ani cenník sa počas bety neuplatňujú. Koniec bety oznámime vopred v aplikácii a e-mailom. Organizácie založené počas bety potom dostanú novú ${TRIAL_DAYS}-dňovú skúšobnú dobu a platiť začnú, len ak si platený tarif samy objednajú. Tarif, ktorý sme organizácii poskytli zadarmo (napr. ako poďakovanie prvým zákazníkom), platí za podmienok, ktoré sme jej oznámili.` },
        { h: 'Vaša zodpovednosť za údaje', p: 'Ak vytvoríte organizáciu a pozvete členov, vystupujete ako prevádzkovateľ ich osobných údajov (mená, zmeny, miesta). Zodpovedáte za právny základ ich spracúvania, za informovanie svojho tímu o spôsobe použitia a za vybavenie žiadostí dotknutých osôb. Aplikáciu nesmiete používať na spracúvanie osobných údajov v rozpore so zákonom.', note: 'Spracúvanie osobných údajov vašich ľudí upravuje Zmluva o spracúvaní osobných údajov na /dpa. Je súčasťou týchto podmienok a organizácia ju uzatvára ich prijatím.' },
        { h: 'Presnosť výkazov', p: 'Záznamy zodpovedajú údajom o začiatku a konci zmeny zadaným v aplikácii. Na mzdové či právne účely si ich overte u zamestnávateľa; nie sme stranou vášho pracovného pomeru.' },
        { h: 'Dostupnosť', p: 'Usilujeme sa o spoľahlivú prevádzku, ale nezaručujeme neprerušovanú či bezchybnú dostupnosť a môžeme funkcie meniť alebo pozastaviť.' },
        { h: 'Zodpovednosť', p: 'V maximálnom rozsahu, ktorý povoľuje zákon, sa aplikácia poskytuje bez záruk a nezodpovedáme za nepriame či následné škody vzniknuté jej používaním.' },
        { h: 'Zmeny', p: 'Aplikáciu aj tieto podmienky môžeme aktualizovať. O podstatných zmenách vás vopred informujeme v aplikácii alebo e-mailom, zmeny cien sa riadia časťou Zmeny cien. Pokračujúcim používaním po zmenách vyjadrujete súhlas s aktualizovaným znením.' },
        { h: 'Rozhodné právo a spory', p: 'Tieto podmienky a zmluvy uzatvorené podľa nich sa riadia právom Českej republiky. Pri spore nám najprv napíšte, skúsime sa dohodnúť. Inak spor rozhodnú príslušné súdy Českej republiky. Spotrebiteľ si zachováva ochranu, ktorú mu dávajú záväzné predpisy štátu, kde žije, a môže využiť aj mimosúdne riešenie sporu na Českej obchodnej inšpekcii (www.coi.cz).' },
        { h: 'Kontakt', p: `Otázky k podmienkam? Napíšte na ${SUPPORT_EMAIL}.` },
    ],
};

const TERMS_UK: LegalContent = {
    title: 'Умови використання',
    updated: TERMS_UPDATED.uk,
    intro: `Ці умови регулюють використання Shiftella (${SERVICE_URL}) і платну підписку. Це договір між постачальником Shiftella («ми») та організацією, яка створює Shiftella для себе («клієнт»), і він стосується кожного, хто користується застосунком. ${TERMS_OPERATOR.uk} Користуючись застосунком, ви погоджуєтеся з цими умовами. Обов’язковою є чеська версія, інші мови — переклади.`,
    sections: [
        { h: 'Сервіс', p: 'Shiftella — вебзастосунок і мобільний застосунок для планування змін, обліку робочого часу, відгулів і табелів малих команд. Ми надаємо його «як є», з функціями тарифу, який має організація.' },
        { h: 'Для кого сервіс', p: 'Shiftella — сервіс для компаній і підприємців, а не для споживачів. Створюючи організацію, ви підтверджуєте, що дієте від імені підприємства або в межах власної підприємницької діяльності і маєте право прийняти ці умови від його імені. Працівники та інші люди, яких запрошує організація, користуються Shiftella в межах цієї організації і нічого не платять.' },
        { h: 'Облікові записи', p: 'Ви відповідаєте за безпеку своїх даних для входу і за правильність інформації, яку вводите. Не передавайте свій обліковий запис іншим.' },
        { h: 'Допустиме використання', p: 'Не зловживайте сервісом, не намагайтеся отримати неавторизований доступ, не порушуйте його роботу і не використовуйте його всупереч законам чи правилам роботодавця.' },
        {
            h: 'Тарифи',
            p: 'Shiftella має три тарифи. Що входить до кожного, вказано в прайсі на сайті (shiftella.app, розділ «Ціни») і в застосунку на сторінці «Підписка».',
            items: [
                `Free: безкоштовно, до ${FREE.members} людей і ${FREE.locations} активна філія, основні функції (облік часу, графік, огляд відпрацьованих годин, запити, оголошення, доступність, push-сповіщення).`,
                `Team: базова ціна за всю організацію охоплює до ${TEAM_INCLUDED_MEMBERS} людей, за кожного наступного учасника сплачується доплата. Щонайбільше ${TEAM.locations} активні філії.`,
                `Business: ціна за кожного учасника організації, без обмежень на кількість людей і філій. Оплачується щонайменше ${BUSINESS_MIN_SEATS} учасників.`,
            ],
            note: 'Підписка завжди стосується однієї організації. Купувати її і керувати нею може лише головний адміністратор організації, і лише на сайті. У мобільних застосунках підписка не продається.',
        },
        { h: 'Пробний період', p: `Кожна нова організація отримує ${TRIAL_DAYS} днів тарифу Business безкоштовно, без картки. Після його завершення вона автоматично переходить на Free, і нічого не списується. Нічого не видаляється: те, що перевищує ліміти Free (люди, філії, дані платних функцій), залишається, але лише для перегляду, доки ви не оформите платний тариф. Якщо ви оформите платний тариф, коли до кінця пробного періоду лишається понад 2 дні, решта пробного періоду збережеться, а платити ви почнете лише після його завершення.` },
        { h: 'Ціни та ПДВ', p: 'Актуальні ціни вказано в прайсі на сайті і в застосунку на сторінці «Підписка», де ви завжди бачите їх перед оформленням. Діє ціна, показана під час оформлення. Ціни вказано в чеських кронах; клієнтам за межами Чехії ми можемо запропонувати їх у євро. Постачальник не є платником ПДВ, тому ціни остаточні і ПДВ до них не додається.' },
        { h: 'Оплата та автоматичне продовження', p: 'Підписка оплачується за організацію наперед, щомісяця або щороку, банківською карткою через Stripe (Stripe Payments Europe, Ltd.). Дані картки ви вводите безпосередньо в Stripe, ми їх не бачимо. Наприкінці кожного періоду підписка продовжується автоматично, і Stripe списує оплату за наступний період, доки ви її не скасуєте. Річна підписка оплачується за весь рік одразу.' },
        { h: 'Team і Business: кількість учасників', p: `У тарифі Team оплачується кожен учасник понад ${TEAM_INCLUDED_MEMBERS}, що входять до базової ціни, у тарифі Business — кількість учасників організації, щонайменше ${BUSINESS_MIN_SEATS}. Кількість змінюється разом з командою: якщо ви додаєте учасника (рахується від запрошення), ціна зростає, якщо вилучаєте — зменшується. У щомісячній підписці різниця за решту періоду з’являється в наступному рахунку. У річній доданих учасників оплачують одразу, а за вилучених нараховується кредит на наступні платежі.` },
        {
            h: 'Зміна тарифу',
            p: 'Тариф і період (щомісяця чи щороку) змінюються в застосунку на сторінці «Підписка». Перед підтвердженням ви бачите нову ціну і те, чи платите одразу, чи отримуєте кредит.',
            items: [
                'Перехід на вищий тариф (Team → Business) або з щомісячної на річну: пропорційну різницю за решту періоду ви сплачуєте одразу.',
                'Перехід на нижчий тариф (Business → Team): невикористана частина ціни зараховується як кредит у наступний рахунок.',
                'Зміна періоду одразу починає новий розрахунковий період. Під час переходу з річної на щомісячну невикористана частина року залишається кредитом на наступні платежі.',
                `Перейти на Team можна, лише якщо організація вкладається в його ліміт філій (щонайбільше ${TEAM.locations} активні філії).`,
            ],
            note: 'Пропорційні суми розраховує Stripe за часом, що залишився до кінця періоду. Під час пробного періоду зміна нічого не коштує.',
        },
        { h: 'Скасування підписки', p: 'Скасувати підписку можна будь-коли в застосунку («Підписка» → «Перейти на Free») або в клієнтському порталі Stripe («Керувати оплатою»). Скасування набирає чинності наприкінці оплаченого періоду: доти все працює, і скасування можна відкликати. Потім організація переходить на Free за тими самими правилами, що й після пробного періоду: нічого не видаляється, а те, що перевищує ліміти Free, доступне лише для перегляду.' },
        {
            h: 'Повернення коштів',
            p: 'За поточний період кошти не повертаються, зокрема у разі скасування чи переходу на нижчий тариф, якщо цього не вимагає закон. Кредити від зміни тарифу чи кількості учасників зараховуються в наступні платежі.',
            note: `Shiftella призначена для підприємців, тому право споживача відмовитися від договору протягом 14 днів зазвичай не застосовується. Якщо підписку все ж оформить споживач (людина, яка діє не в межах своєї підприємницької діяльності), він може відмовитися від договору без пояснення причин протягом 14 днів з дня оформлення, надіславши лист на ${SUPPORT_EMAIL}. Ми повернемо кошти протягом 14 днів у той самий спосіб, яким їх було сплачено. Якщо ви попросили, щоб сервіс почав працювати одразу, і вже ним користувалися, ми повернемо ціну за вирахуванням пропорційної частини за час до відмови.`,
        },
        { h: 'Невдала оплата', p: 'Якщо оплата не пройшла, Stripe кілька разів повторить спробу. Тим часом підписка має статус «Оплата не пройшла», тариф далі працює, а в клієнтському порталі можна змінити картку. Якщо оплату так і не вдасться отримати, підписка завершиться і організація перейде на Free. Нічого не видаляється: те, що перевищує ліміти Free, доступне лише для перегляду, доки ви знову не оформите платний тариф.' },
        { h: 'Зміна цін', p: 'Ми можемо змінювати ціни. Про зміну ми повідомимо щонайменше за 30 днів листом головному адміністратору організації. Нова ціна діє з першого розрахункового періоду, що почнеться після цього строку; поточний період не змінюється. Якщо ви не згодні з новою ціною, скасуйте підписку до того часу.' },
        { h: 'Рахунки', p: 'Квитанцію про кожен платіж ви отримаєте листом, а всі квитанції знайдете в клієнтському порталі Stripe («Керувати оплатою»). Там же можна змінити платіжні дані (ім’я чи назву компанії, адресу, податковий номер).' },
        { h: 'Безкоштовна бета', p: `Поки триває безкоштовна бета, усі організації безкоштовно мають тариф Business без обмежень, і нічого купити не можна. Пробний період і прайс під час бети не застосовуються. Про завершення бети ми повідомимо заздалегідь у застосунку та листом. Організації, створені під час бети, тоді отримають новий ${TRIAL_DAYS}-денний пробний період і платитимуть, лише якщо самі оформлять платний тариф. Тариф, який ми надали організації безкоштовно (напр. як подяку першим клієнтам), діє на умовах, про які ми їй повідомили.` },
        { h: 'Ваша відповідальність за дані', p: 'Якщо ви створюєте організацію і запрошуєте учасників, ви є контролером їхніх персональних даних (імена, зміни, місця). Ви відповідаєте за правову підставу їх обробки, за інформування команди про те, як вони використовуються, і за виконання запитів суб’єктів даних. Не можна використовувати застосунок для незаконної обробки персональних даних.', note: 'Обробку персональних даних ваших людей регулює Договір про обробку персональних даних на /dpa. Він є частиною цих умов, і організація укладає його, приймаючи їх.' },
        { h: 'Точність табелів', p: 'Записи відображають дані про початок і кінець зміни, введені в застосунку. Для нарахування зарплати чи юридичних цілей перевіряйте їх у роботодавця; ми не є стороною ваших трудових відносин.' },
        { h: 'Доступність', p: 'Ми прагнемо надійної роботи сервісу, але не гарантуємо безперервної чи безпомилкової доступності і можемо змінювати або призупиняти функції.' },
        { h: 'Відповідальність', p: 'У максимальному обсязі, дозволеному законом, застосунок надається без гарантій, і ми не відповідаємо за непрямі чи похідні збитки, що виникли внаслідок його використання.' },
        { h: 'Зміни', p: 'Ми можемо оновлювати застосунок і ці умови. Про суттєві зміни ми повідомимо заздалегідь у застосунку або листом; зміни цін регулює розділ «Зміна цін». Продовжуючи користуватися застосунком після змін, ви погоджуєтеся з оновленими умовами.' },
        { h: 'Застосовне право і спори', p: 'Ці умови та договори, укладені відповідно до них, регулюються правом Чеської Республіки. У разі спору спершу напишіть нам, і ми спробуємо домовитися. Інакше спір вирішать компетентні суди Чеської Республіки. Споживач зберігає захист, який йому надають обов’язкові норми країни, де він проживає, і може також скористатися позасудовим врегулюванням спору в Чеській торговій інспекції (ČOI, www.coi.cz).' },
        { h: 'Контакти', p: `Питання щодо умов? Пишіть на ${SUPPORT_EMAIL}.` },
    ],
};

// --- Data Processing Agreement (public page /dpa, GDPR art. 28) ---------------
// Concluded by accepting the Terms when an organization is created (sign-up).
// The organization is the controller, the operator of Shiftella the processor.
// Data types, sub-processors and transfers come from ORG_DATA, PROCESSORS and
// TRANSFERS, so they always match the Privacy Policy.
//
// The processor is named through DPA_PROCESSOR (see @shared/business).

const DPA_UPDATED: Record<LegalLang, string> = {
    cs: 'Účinná od 10. prosince 2026',
    en: 'Effective from 10 December 2026',
    sk: 'Účinná od 10. decembra 2026',
    uk: 'Діє з 10 грудня 2026 року',
};

const DPA_CS: LegalContent = {
    title: 'Smlouva o zpracování osobních údajů',
    updated: DPA_UPDATED.cs,
    intro: `Tato smlouva podle čl. 28 GDPR upravuje, jak Shiftella (${SERVICE_URL}) zpracovává osobní údaje pro organizace, které ji používají. Je součástí Podmínek použití (/terms). Závazná je česká verze, ostatní jazyky jsou překlady.`,
    sections: [
        {
            h: 'Smluvní strany',
            p: 'Správce: organizace (firma nebo podnikatel), která si v Shiftelle založila organizaci a přijala Podmínky použití. Jedná za ni ten, kdo organizaci založil, a její hlavní admin.',
            note: DPA_PROCESSOR.cs,
        },
        { h: 'Předmět a doba trvání', p: 'Zpracovatel zpracovává osobní údaje pro správce jen proto, aby mu poskytoval Shiftellu podle Podmínek použití. Smlouva platí, dokud organizace Shiftellu používá, a končí smazáním organizace. Povinnosti týkající se mlčenlivosti a výmazu údajů trvají i potom.' },
        {
            h: 'Povaha a účel zpracování',
            p: 'Zpracování probíhá automatizovaně v cloudu: ukládání, třídění, zobrazení oprávněným uživatelům, výpočty (hodiny, náklady, zůstatky), exporty, odesílání oznámení a e-mailů a výmaz. Účely:',
            items: [
                'plánování směn a evidence docházky,',
                'volno, nepřítomnost a zůstatky dovolené,',
                'výkazy, mzdové údaje a podklady pro mzdy,',
                'komunikace v týmu: oznámení, poznámky, žádosti a upozornění,',
                'dokumenty zaměstnanců a hlídání jejich platnosti,',
                'záznam aktivit, zabezpečení a podpora.',
            ],
        },
        {
            h: 'Druhy osobních údajů',
            p: 'Podle toho, které funkce organizace používá:',
            items: ORG_DATA.cs,
            note: 'Zvláštní kategorie: zdravotní průkaz, druhy nepřítomnosti jako nemoc, lékař nebo OČR a posudky o zdravotní způsobilosti mohou vypovídat o zdraví. Správce je v Shiftelle vede jen v rozsahu, který mu ukládá zákon. Diagnózy a lékařské zprávy do aplikace nepatří.',
        },
        { h: 'Kategorie subjektů údajů', p: 'Lidé, které organizace do Shiftelly pozve nebo o nichž v ní vede záznamy: zaměstnanci a další pracovníci, vedoucí, admini a majitelé organizace. Ukázková data obsahují jen vymyšlené osoby.' },
        { h: 'Pokyny správce', p: 'Zpracovatel zpracovává údaje jen na základě doložených pokynů správce. Pokyny jsou Podmínky použití, tato smlouva a to, co správce v aplikaci nastaví a udělá (nastavení, role, pozvánky, mazání). Ukládá-li zpracovateli jiné zpracování právo EU nebo Česka, předem to správci oznámí, pokud to zákon nezakazuje. Má-li zpracovatel za to, že pokyn porušuje GDPR nebo jiné předpisy o ochraně údajů, bez odkladu na to správce upozorní.' },
        { h: 'Mlčenlivost a přístup', p: 'Každý, kdo má u zpracovatele k údajům přístup, je vázán mlčenlivostí. Provozovatel používá svůj technický přístup jen k provozu a zabezpečení služby, k podpoře na žádost organizace a tam, kde to ukládá zákon. Údaje nepoužíváme pro vlastní účely, neprodáváme je a nepoužíváme k reklamě ani k profilování.' },
        {
            h: 'Zabezpečení',
            p: 'Zpracovatel přijal technická a organizační opatření podle čl. 32 GDPR, zejména:',
            items: [
                'šifrovanou komunikaci (HTTPS s HSTS) a šifrování uložených dat u poskytovatele databáze,',
                'oddělení organizací a přístup podle rolí, který hlídá přímo databáze (Row Level Security),',
                'hesla uložená jen jako hash a zablokování přihlášení na 15 minut po opakovaných neúspěšných pokusech,',
                'dokumenty v neveřejném úložišti s odkazy platnými 60 sekund,',
                'čas příchodu a odchodu určený serverem a záznam aktivit o změnách v organizaci,',
                'přísnou bezpečnostní politiku obsahu (CSP) na webu a automatické zálohy databáze.',
            ],
            note: 'Správce odpovídá za to, koho pozve, jaké role a oprávnění mu dá a jak chrání své přihlašovací údaje.',
        },
        {
            h: 'Další zpracovatelé',
            p: 'Správce dává obecné povolení zapojit další zpracovatele. Nyní to jsou:',
            items: PROCESSORS.cs,
            note: 'Každého z nich smluvně zavazujeme ke stejné ochraně údajů a za jeho plnění odpovídáme. O novém nebo vyměněném zpracovateli správce informujeme nejméně 30 dní předem e-mailem nebo v aplikaci. Správce může ze závažných důvodů ochrany údajů vznést námitku. Nenajdeme-li společně řešení, může předplatné zrušit a nechat svá data smazat dřív, než změna nastane. Volitelné funkce včetně Telegramu popisují Zásady ochrany osobních údajů.',
        },
        { h: 'Předávání mimo EU', p: TRANSFERS.cs },
        {
            h: 'Součinnost se správcem',
            p: 'S ohledem na povahu zpracování zpracovatel správci pomáhá:',
            items: [
                'vyřizovat žádosti subjektů údajů (přístup, oprava, výmaz, přenositelnost, omezení, námitka): aplikace umí export údajů a smazání účtu a žádost, která přijde k nám, správci bez odkladu předáme;',
                'plnit povinnosti podle čl. 32 až 36 GDPR (zabezpečení, ohlašování porušení, posouzení vlivu na ochranu údajů a předchozí konzultace s úřadem) tím, že mu poskytne informace, které má k dispozici.',
            ],
        },
        { h: 'Porušení zabezpečení', p: 'Porušení zabezpečení osobních údajů zpracovatel ohlásí správci bez zbytečného odkladu, nejpozději do 48 hodin od chvíle, kdy se o něm dozvěděl, e-mailem hlavnímu adminovi organizace. Popíše, co se stalo, kterých údajů a lidí se to týká, jaké to může mít následky a co udělal. Co zatím neví, doplní, jakmile to zjistí. Správci pomůže s ohlášením Úřadu pro ochranu osobních údajů a s informováním dotčených lidí.' },
        { h: 'Konec zpracování: výmaz a vrácení údajů', p: `Správce si údaje může kdykoli stáhnout pomocí exportů v aplikaci, nebo nás požádat na ${SUPPORT_EMAIL}, abychom mu údaje organizace poslali v běžném strojově čitelném formátu. Smazáním organizace smažeme všechny její osobní údaje včetně souborů. Zálohy se přepisují a smazané údaje z nich zmizí nejpozději do 30 dnů. Údaje si ponecháme, jen pokud to ukládá právo EU nebo Česka.` },
        { h: 'Audity a informace', p: 'Zpracovatel dá správci k dispozici všechny informace potřebné k doložení, že plní čl. 28 GDPR, a umožní audity včetně kontrol, které provede správce nebo jím pověřený auditor, a přispěje k nim. Termín a rozsah se nejdřív dohodnou. Přednostně odpovídáme písemně a dokumenty, včetně dokumentů našich zpracovatelů.' },
        { h: 'Povinnosti správce', p: 'Správce odpovídá za právní základ zpracování, za informování svých lidí (může je odkázat na Zásady ochrany osobních údajů), za to, že v Shiftelle vede jen údaje, které potřebuje, a za zákonnost svých pokynů.' },
        { h: 'Uzavření, změny a podepsaná kopie', p: `Smlouva se uzavírá přijetím Podmínek použití při založení organizace. Organizace založené dříve ji přijímají dalším používáním služby. Změny oznámíme předem v aplikaci nebo e-mailem. Ve věcech osobních údajů má tato smlouva přednost před Podmínkami použití. Řídí se právem České republiky. Podepsanou kopii smlouvy vám na požádání pošleme, napište na ${SUPPORT_EMAIL}.` },
    ],
};

const DPA_EN: LegalContent = {
    title: 'Data Processing Agreement',
    updated: DPA_UPDATED.en,
    intro: `This agreement under Art. 28 GDPR sets out how Shiftella (${SERVICE_URL}) processes personal data for the organizations that use it. It is part of the Terms of Service (/terms). The Czech version is the binding one; the others are translations.`,
    sections: [
        {
            h: 'Parties',
            p: 'Controller: the organization (a business or a self-employed person) that has created an organization in Shiftella and accepted the Terms of Service. The person who created it and its Head Admin act on its behalf.',
            note: DPA_PROCESSOR.en,
        },
        { h: 'Subject and duration', p: 'The processor processes personal data for the controller only to provide Shiftella under the Terms of Service. The agreement lasts as long as the organization uses Shiftella and ends when the organization is deleted. The obligations on confidentiality and on deleting data continue after that.' },
        {
            h: 'Nature and purpose of processing',
            p: 'Processing is automated, in the cloud: storing, organizing, showing data to authorized users, calculations (hours, costs, balances), exports, sending notifications and emails, and deletion. Purposes:',
            items: [
                'planning shifts and recording attendance,',
                'time off, absences and leave balances,',
                'timesheets, pay data and payroll exports,',
                'team communication: announcements, notes, requests and notifications,',
                'employee documents and tracking their expiry,',
                'the activity log, security and support.',
            ],
        },
        {
            h: 'Types of personal data',
            p: 'Depending on which features the organization uses:',
            items: ORG_DATA.en,
            note: 'Special categories: a health certificate, absence types such as sick day, doctor or OČR, and medical fitness assessments can reveal information about health. The controller keeps them in Shiftella only to the extent the law requires. Diagnoses and medical reports do not belong in the app.',
        },
        { h: 'Categories of data subjects', p: 'People whom the organization invites to Shiftella or keeps records about in it: employees and other workers, managers, admins and owners of the organization. Demo data contains made-up people only.' },
        { h: 'The controller’s instructions', p: 'The processor processes the data only on the controller’s documented instructions. The instructions are the Terms of Service, this agreement, and what the controller sets up and does in the app (settings, roles, invitations, deletion). If EU or Czech law requires the processor to process the data otherwise, it tells the controller first, unless the law forbids that. If the processor believes an instruction breaks the GDPR or other data protection law, it tells the controller without delay.' },
        { h: 'Confidentiality and access', p: 'Everyone with access to the data on the processor’s side is bound by confidentiality. The operator uses its technical access only to run and secure the service, for support at the organization’s request, and where the law requires. We don’t use the data for our own purposes, don’t sell it and don’t use it for advertising or profiling.' },
        {
            h: 'Security',
            p: 'The processor has taken technical and organizational measures under Art. 32 GDPR, in particular:',
            items: [
                'encrypted traffic (HTTPS with HSTS) and encryption of stored data by the database provider,',
                'separation of organizations and role-based access enforced by the database itself (Row Level Security),',
                'passwords stored only as hashes, and sign-in locked for 15 minutes after repeated failed attempts,',
                'documents in private storage with links valid for 60 seconds,',
                'clock-in and clock-out times set by the server, and an activity log of changes in the organization,',
                'a strict Content Security Policy (CSP) on the website, and automatic database backups.',
            ],
            note: 'The controller is responsible for whom it invites, which roles and permissions it gives them and how it protects its own sign-in details.',
        },
        {
            h: 'Sub-processors',
            p: 'The controller gives general authorization to engage other processors. They are currently:',
            items: PROCESSORS.en,
            note: 'We bind each of them by contract to the same data protection and remain responsible for them. We tell the controller about a new or replaced sub-processor at least 30 days in advance, by email or in the app. The controller may object on serious data protection grounds. If we can’t find a solution together, it may cancel the subscription and have its data deleted before the change takes effect. Optional features, including Telegram, are described in the Privacy Policy.',
        },
        { h: 'Transfers outside the EU', p: TRANSFERS.en },
        {
            h: 'Assisting the controller',
            p: 'Taking into account the nature of the processing, the processor helps the controller to:',
            items: [
                'handle requests from data subjects (access, rectification, erasure, portability, restriction, objection): the app offers a data export and account deletion, and we pass any request that reaches us on to the controller without delay;',
                'meet its obligations under Art. 32 to 36 GDPR (security, breach notification, data protection impact assessment and prior consultation with the authority) by giving it the information the processor has.',
            ],
        },
        { h: 'Personal data breach', p: 'The processor notifies the controller of a personal data breach without undue delay, at the latest within 48 hours of becoming aware of it, by email to the organization’s Head Admin. It describes what happened, which data and people are affected, the likely consequences and what it has done. What it doesn’t know yet, it adds as soon as it finds out. It helps the controller notify the Czech data protection authority (ÚOOÚ) and inform the people affected.' },
        { h: 'End of processing: deletion and return of data', p: `The controller can download its data at any time with the exports in the app, or ask us at ${SUPPORT_EMAIL} to send it the organization’s data in a common machine-readable format. When the organization is deleted, we delete all its personal data, including files. Backups rotate, and the deleted data is gone from them within 30 days at the latest. We keep data only where EU or Czech law requires it.` },
        { h: 'Audits and information', p: 'The processor makes available to the controller all information needed to demonstrate compliance with Art. 28 GDPR, and allows for and contributes to audits, including inspections, by the controller or an auditor it appoints. The date and scope are agreed first. We prefer to answer in writing and with documents, including those of our sub-processors.' },
        { h: 'The controller’s obligations', p: 'The controller is responsible for the legal basis of the processing, for informing its people (it may point them to the Privacy Policy), for keeping in Shiftella only the data it needs, and for its instructions being lawful.' },
        { h: 'Conclusion, changes and a signed copy', p: `The agreement is concluded by accepting the Terms of Service when creating an organization. Organizations created earlier accept it by continuing to use the service. We announce changes in advance, in the app or by email. In matters of personal data this agreement takes precedence over the Terms of Service. It is governed by Czech law. We send a signed copy on request: write to ${SUPPORT_EMAIL}.` },
    ],
};

// Slovak GDPR terms: "prevádzkovateľ" = controller, "sprostredkovateľ" = processor;
// the service operator is "poskytovateľ".
const DPA_SK: LegalContent = {
    title: 'Zmluva o spracúvaní osobných údajov',
    updated: DPA_UPDATED.sk,
    intro: `Táto zmluva podľa čl. 28 GDPR upravuje, ako Shiftella (${SERVICE_URL}) spracúva osobné údaje pre organizácie, ktoré ju používajú. Je súčasťou Podmienok používania (/terms). Záväzná je česká verzia, ostatné jazyky sú preklady.`,
    sections: [
        {
            h: 'Zmluvné strany',
            p: 'Prevádzkovateľ: organizácia (firma alebo podnikateľ), ktorá si v Shiftelle založila organizáciu a prijala Podmienky používania. Koná za ňu ten, kto organizáciu založil, a jej hlavný admin.',
            note: DPA_PROCESSOR.sk,
        },
        { h: 'Predmet a doba trvania', p: 'Sprostredkovateľ spracúva osobné údaje pre prevádzkovateľa len preto, aby mu poskytoval Shiftellu podľa Podmienok používania. Zmluva platí, kým organizácia Shiftellu používa, a končí zmazaním organizácie. Povinnosti týkajúce sa mlčanlivosti a vymazania údajov trvajú aj potom.' },
        {
            h: 'Povaha a účel spracúvania',
            p: 'Spracúvanie prebieha automatizovane v cloude: ukladanie, triedenie, zobrazenie oprávneným používateľom, výpočty (hodiny, náklady, zostatky), exporty, odosielanie oznámení a e-mailov a vymazanie. Účely:',
            items: [
                'plánovanie zmien a evidencia dochádzky,',
                'voľno, neprítomnosť a zostatky dovolenky,',
                'výkazy, mzdové údaje a podklady pre mzdy,',
                'komunikácia v tíme: oznámenia, poznámky, žiadosti a upozornenia,',
                'dokumenty zamestnancov a sledovanie ich platnosti,',
                'záznam aktivít, zabezpečenie a podpora.',
            ],
        },
        {
            h: 'Druhy osobných údajov',
            p: 'Podľa toho, ktoré funkcie organizácia používa:',
            items: ORG_DATA.sk,
            note: 'Osobitné kategórie: zdravotný preukaz, druhy neprítomnosti ako choroba, lekár alebo OČR a posudky o zdravotnej spôsobilosti môžu vypovedať o zdraví. Prevádzkovateľ ich v Shiftelle vedie len v rozsahu, ktorý mu ukladá zákon. Diagnózy a lekárske správy do aplikácie nepatria.',
        },
        { h: 'Kategórie dotknutých osôb', p: 'Ľudia, ktorých organizácia do Shiftelly pozve alebo o ktorých v nej vedie záznamy: zamestnanci a ďalší pracovníci, vedúci, admini a majitelia organizácie. Ukážkové údaje obsahujú len vymyslené osoby.' },
        { h: 'Pokyny prevádzkovateľa', p: 'Sprostredkovateľ spracúva údaje len na základe zdokumentovaných pokynov prevádzkovateľa. Pokynmi sú Podmienky používania, táto zmluva a to, čo prevádzkovateľ v aplikácii nastaví a urobí (nastavenia, roly, pozvánky, mazanie). Ak sprostredkovateľovi ukladá iné spracúvanie právo EÚ alebo Česka, vopred to prevádzkovateľovi oznámi, ak to zákon nezakazuje. Ak sa sprostredkovateľ domnieva, že pokyn porušuje GDPR alebo iné predpisy o ochrane údajov, bezodkladne na to prevádzkovateľa upozorní.' },
        { h: 'Mlčanlivosť a prístup', p: 'Každý, kto má u sprostredkovateľa k údajom prístup, je viazaný mlčanlivosťou. Poskytovateľ používa svoj technický prístup len na prevádzku a zabezpečenie služby, na podporu na žiadosť organizácie a tam, kde to ukladá zákon. Údaje nepoužívame na vlastné účely, nepredávame ich a nepoužívame na reklamu ani na profilovanie.' },
        {
            h: 'Zabezpečenie',
            p: 'Sprostredkovateľ prijal technické a organizačné opatrenia podľa čl. 32 GDPR, najmä:',
            items: [
                'šifrovanú komunikáciu (HTTPS s HSTS) a šifrovanie uložených údajov u poskytovateľa databázy,',
                'oddelenie organizácií a prístup podľa rolí, ktorý stráži priamo databáza (Row Level Security),',
                'heslá uložené len ako hash a zablokovanie prihlásenia na 15 minút po opakovaných neúspešných pokusoch,',
                'dokumenty v neverejnom úložisku s odkazmi platnými 60 sekúnd,',
                'čas príchodu a odchodu určený serverom a záznam aktivít o zmenách v organizácii,',
                'prísnu bezpečnostnú politiku obsahu (CSP) na webe a automatické zálohy databázy.',
            ],
            note: 'Prevádzkovateľ zodpovedá za to, koho pozve, aké roly a oprávnenia mu dá a ako chráni svoje prihlasovacie údaje.',
        },
        {
            h: 'Ďalší sprostredkovatelia',
            p: 'Prevádzkovateľ dáva všeobecné povolenie zapojiť ďalších sprostredkovateľov. Teraz sú to:',
            items: PROCESSORS.sk,
            note: 'Každého z nich zmluvne zaväzujeme k rovnakej ochrane údajov a za jeho plnenie zodpovedáme. O novom alebo vymenenom sprostredkovateľovi prevádzkovateľa informujeme najmenej 30 dní vopred e-mailom alebo v aplikácii. Prevádzkovateľ môže zo závažných dôvodov ochrany údajov namietať. Ak spoločne nenájdeme riešenie, môže predplatné zrušiť a nechať svoje údaje zmazať skôr, ako zmena nastane. Voliteľné funkcie vrátane Telegramu opisujú Zásady ochrany osobných údajov.',
        },
        { h: 'Prenos mimo EÚ', p: TRANSFERS.sk },
        {
            h: 'Súčinnosť s prevádzkovateľom',
            p: 'So zreteľom na povahu spracúvania sprostredkovateľ prevádzkovateľovi pomáha:',
            items: [
                'vybavovať žiadosti dotknutých osôb (prístup, oprava, vymazanie, prenosnosť, obmedzenie, námietka): aplikácia ponúka export údajov a zmazanie účtu a žiadosť, ktorá príde k nám, prevádzkovateľovi bezodkladne odovzdáme;',
                'plniť povinnosti podľa čl. 32 až 36 GDPR (zabezpečenie, oznamovanie porušení, posúdenie vplyvu na ochranu údajov a predchádzajúca konzultácia s úradom) tým, že mu poskytne informácie, ktoré má k dispozícii.',
            ],
        },
        { h: 'Porušenie ochrany údajov', p: 'Porušenie ochrany osobných údajov sprostredkovateľ oznámi prevádzkovateľovi bez zbytočného odkladu, najneskôr do 48 hodín od chvíle, keď sa o ňom dozvedel, e-mailom hlavnému adminovi organizácie. Opíše, čo sa stalo, ktorých údajov a ľudí sa to týka, aké to môže mať následky a čo urobil. Čo zatiaľ nevie, doplní, len čo to zistí. Prevádzkovateľovi pomôže s oznámením dozornému úradu a s informovaním dotknutých ľudí.' },
        { h: 'Koniec spracúvania: vymazanie a vrátenie údajov', p: `Prevádzkovateľ si údaje môže kedykoľvek stiahnuť pomocou exportov v aplikácii alebo nás požiadať na ${SUPPORT_EMAIL}, aby sme mu údaje organizácie poslali v bežnom strojovo čitateľnom formáte. Zmazaním organizácie zmažeme všetky jej osobné údaje vrátane súborov. Zálohy sa prepisujú a zmazané údaje z nich zmiznú najneskôr do 30 dní. Údaje si ponecháme, len ak to ukladá právo EÚ alebo Česka.` },
        { h: 'Audity a informácie', p: 'Sprostredkovateľ dá prevádzkovateľovi k dispozícii všetky informácie potrebné na preukázanie, že plní čl. 28 GDPR, a umožní audity vrátane kontrol, ktoré vykoná prevádzkovateľ alebo ním poverený audítor, a prispeje k nim. Termín a rozsah sa najprv dohodnú. Prednostne odpovedáme písomne a dokumentmi, vrátane dokumentov našich sprostredkovateľov.' },
        { h: 'Povinnosti prevádzkovateľa', p: 'Prevádzkovateľ zodpovedá za právny základ spracúvania, za informovanie svojich ľudí (môže ich odkázať na Zásady ochrany osobných údajov), za to, že v Shiftelle vedie len údaje, ktoré potrebuje, a za zákonnosť svojich pokynov.' },
        { h: 'Uzavretie, zmeny a podpísaná kópia', p: `Zmluva sa uzatvára prijatím Podmienok používania pri založení organizácie. Organizácie založené skôr ju prijímajú ďalším používaním služby. Zmeny oznámime vopred v aplikácii alebo e-mailom. Vo veciach osobných údajov má táto zmluva prednosť pred Podmienkami používania. Riadi sa právom Českej republiky. Podpísanú kópiu zmluvy vám na požiadanie pošleme, napíšte na ${SUPPORT_EMAIL}.` },
    ],
};

const DPA_UK: LegalContent = {
    title: 'Договір про обробку персональних даних',
    updated: DPA_UPDATED.uk,
    intro: `Цей договір відповідно до ст. 28 GDPR визначає, як Shiftella (${SERVICE_URL}) обробляє персональні дані для організацій, які нею користуються. Він є частиною Умов використання (/terms). Обов’язковою є чеська версія, інші мови — переклади.`,
    sections: [
        {
            h: 'Сторони',
            p: 'Контролер: організація (компанія чи підприємець), яка створила організацію в Shiftella і прийняла Умови використання. Від її імені діють той, хто створив організацію, і її головний адміністратор.',
            note: DPA_PROCESSOR.uk,
        },
        { h: 'Предмет і строк дії', p: 'Обробник обробляє персональні дані для контролера лише для того, щоб надавати йому Shiftella відповідно до Умов використання. Договір діє, доки організація користується Shiftella, і припиняється з видаленням організації. Обов’язки щодо конфіденційності та видалення даних діють і після цього.' },
        {
            h: 'Характер і мета обробки',
            p: 'Обробка відбувається автоматизовано в хмарі: зберігання, впорядкування, показ уповноваженим користувачам, розрахунки (години, витрати, залишки), експорт, надсилання сповіщень і листів та видалення. Цілі:',
            items: [
                'планування змін і облік робочого часу,',
                'відгули, відсутності та залишки відпустки,',
                'табелі, дані про оплату та дані для нарахування зарплати,',
                'комунікація в команді: оголошення, нотатки, запити та сповіщення,',
                'документи працівників і контроль строку їх дії,',
                'журнал дій, безпека та підтримка.',
            ],
        },
        {
            h: 'Види персональних даних',
            p: 'Залежно від того, якими функціями користується організація:',
            items: ORG_DATA.uk,
            note: 'Особливі категорії: санітарна книжка, типи відсутності як-от хвороба, лікар чи OČR, а також висновки про придатність до роботи можуть містити відомості про здоров’я. Контролер веде їх у Shiftella лише в обсязі, якого вимагає закон. Діагнозам і медичним висновкам у застосунку не місце.',
        },
        { h: 'Категорії суб’єктів даних', p: 'Люди, яких організація запрошує до Shiftella або про яких веде в ній записи: працівники та інші виконавці робіт, керівники, адміністратори та власники організації. Демонстраційні дані містять лише вигаданих людей.' },
        { h: 'Вказівки контролера', p: 'Обробник обробляє дані лише за документованими вказівками контролера. Вказівками є Умови використання, цей договір і те, що контролер налаштовує та робить у застосунку (налаштування, ролі, запрошення, видалення). Якщо право ЄС чи Чехії вимагає від обробника іншої обробки, він заздалегідь повідомляє про це контролера, якщо закон цього не забороняє. Якщо обробник вважає, що вказівка порушує GDPR чи інші норми про захист даних, він негайно повідомляє про це контролера.' },
        { h: 'Конфіденційність і доступ', p: 'Кожен, хто має доступ до даних з боку обробника, зобов’язаний зберігати конфіденційність. Постачальник використовує свій технічний доступ лише для роботи й безпеки сервісу, для підтримки на прохання організації і там, де цього вимагає закон. Ми не використовуємо дані для власних цілей, не продаємо їх і не використовуємо для реклами чи профілювання.' },
        {
            h: 'Безпека',
            p: 'Обробник ужив технічних і організаційних заходів відповідно до ст. 32 GDPR, зокрема:',
            items: [
                'зашифровані з’єднання (HTTPS з HSTS) і шифрування збережених даних постачальником бази даних,',
                'відокремлення організацій і доступ за ролями, який забезпечує сама база даних (Row Level Security),',
                'паролі, що зберігаються лише як хеші, і блокування входу на 15 хвилин після кількох невдалих спроб,',
                'документи в закритому сховищі з посиланнями, що діють 60 секунд,',
                'час приходу та відходу, який визначає сервер, і журнал дій зі змінами в організації,',
                'сувора політика безпеки вмісту (CSP) на сайті та автоматичні резервні копії бази даних.',
            ],
            note: 'Контролер відповідає за те, кого запрошує, які ролі та дозволи надає і як захищає власні дані для входу.',
        },
        {
            h: 'Інші обробники',
            p: 'Контролер надає загальний дозвіл залучати інших обробників. Зараз це:',
            items: PROCESSORS.uk,
            note: 'Кожного з них ми договором зобов’язуємо до такого самого захисту даних і відповідаємо за них. Про нового чи заміненого обробника ми повідомляємо контролера щонайменше за 30 днів листом або в застосунку. Контролер може заперечити з вагомих причин захисту даних. Якщо ми разом не знайдемо рішення, він може скасувати підписку і попросити видалити свої дані до того, як зміна набуде чинності. Додаткові функції, зокрема Telegram, описано в Політиці конфіденційності.',
        },
        { h: 'Передавання за межі ЄС', p: TRANSFERS.uk },
        {
            h: 'Сприяння контролеру',
            p: 'З огляду на характер обробки обробник допомагає контролеру:',
            items: [
                'виконувати запити суб’єктів даних (доступ, виправлення, видалення, перенесення, обмеження, заперечення): застосунок має експорт даних і видалення облікового запису, а запит, що надійде до нас, ми без затримки передамо контролеру;',
                'виконувати обов’язки за ст. 32–36 GDPR (безпека, повідомлення про порушення, оцінка впливу на захист даних і попередня консультація з органом), надаючи інформацію, якою обробник володіє.',
            ],
        },
        { h: 'Порушення безпеки даних', p: 'Про порушення безпеки персональних даних обробник повідомляє контролера без зайвої затримки, не пізніше ніж за 48 годин з моменту, коли про нього дізнався, листом головному адміністратору організації. Він описує, що сталося, яких даних і людей це стосується, які можуть бути наслідки і що він зробив. Чого ще не знає, додає, щойно з’ясує. Він допомагає контролеру повідомити чеський орган захисту даних (ÚOOÚ) і поінформувати людей, яких це стосується.' },
        { h: 'Завершення обробки: видалення і повернення даних', p: `Контролер може будь-коли завантажити свої дані через експорт у застосунку або попросити нас на ${SUPPORT_EMAIL} надіслати дані організації у поширеному машинозчитуваному форматі. Після видалення організації ми видаляємо всі її персональні дані разом із файлами. Резервні копії перезаписуються, і видалені дані зникають з них не пізніше ніж за 30 днів. Дані ми зберігаємо, лише якщо цього вимагає право ЄС чи Чехії.` },
        { h: 'Аудити та інформація', p: 'Обробник надає контролеру всю інформацію, потрібну, щоб довести виконання ст. 28 GDPR, і дає змогу проводити аудити, зокрема перевірки, які здійснює контролер або уповноважений ним аудитор, та сприяє їм. Дату й обсяг спершу узгоджують. Переважно ми відповідаємо письмово і надаємо документи, зокрема документи наших обробників.' },
        { h: 'Обов’язки контролера', p: 'Контролер відповідає за правову підставу обробки, за інформування своїх людей (може відіслати їх до Політики конфіденційності), за те, щоб вести в Shiftella лише потрібні дані, і за законність своїх вказівок.' },
        { h: 'Укладення, зміни і підписана копія', p: `Договір укладається прийняттям Умов використання під час створення організації. Організації, створені раніше, приймають його, продовжуючи користуватися сервісом. Про зміни ми повідомляємо заздалегідь у застосунку або листом. У питаннях персональних даних цей договір має перевагу над Умовами використання. Він регулюється правом Чеської Республіки. Підписану копію договору надішлемо на запит — пишіть на ${SUPPORT_EMAIL}.` },
    ],
};

type LegalDocs = Record<BaseLang, LegalContent> & Partial<Record<LegalLang, LegalContent>>;

export const LEGAL: Record<LegalDoc, LegalDocs> = {
    privacy: { cs: PRIVACY_CS, en: PRIVACY_EN, sk: PRIVACY_SK, uk: PRIVACY_UK },
    deleteAccount: { cs: DELETE_CS, en: DELETE_EN, sk: DELETE_SK, uk: DELETE_UK },
    terms: { cs: TERMS_CS, en: TERMS_EN, sk: TERMS_SK, uk: TERMS_UK },
    dpa: { cs: DPA_CS, en: DPA_EN, sk: DPA_SK, uk: DPA_UK },
};

/** The document in `language`, or in its base language when it has no translation. */
export function legalContent(doc: LegalDoc, language: Language): LegalContent {
    return LEGAL[doc][language] ?? LEGAL[doc][BASE_LANGUAGE[language]];
}
