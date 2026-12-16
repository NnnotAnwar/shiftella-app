/**
 * The newest What's new posts for the fake backend (demo, screenshots, e2e) —
 * a snapshot of the newest `app_updates` rows. Not the source of
 * truth: production posts live in the database.
 */
export const DEMO_APP_UPDATES = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    codename: null,
    published: true,
    released_on: "2026-12-16",
    texts: {
      cs: {
        items: [
          {
            kind: "improved",
            text: "Kiosk ukáže příchod, odchod, změnu rozpisu nebo nový PIN hned, bez čekání a bez obnovení.",
          },
          {
            kind: "improved",
            text: "Hodiny na kiosku ukazují i sekundy, když je na displeji místo.",
          },
          {
            kind: "improved",
            text: "Kiosk drží velikost obrazovky: stránka se neposouvá, posouvá se jen dlouhý seznam jmen. Jako kiosk poslouží i telefon, na výšku i naležato.",
          },
          {
            kind: "new",
            text: "Kiosk si můžete vyzkoušet v ukázce: na webu u funkce kiosku, nebo v ukázce u nastavení kiosku. Ukázkový PIN je 1234.",
          },
          {
            kind: "fixed",
            text: "Kiosk přidaný na plochu iPadu už nemá hlavičku schovanou pod stavovým řádkem.",
          },
          {
            kind: "fixed",
            text: "Profil kolegy z Domů, Rozpisu, Výkazů a Protokolu aktivit se zase otevře místo hlášky „Profil nenalezen“.",
          },
        ],
        summary:
          "Zařízení u vchodu se aktualizuje hned a profil kolegy se zase otevře.",
        title: "Kiosk v reálném čase",
      },
      en: {
        items: [
          {
            kind: "improved",
            text: "The kiosk shows a clock in, clock out, schedule change or new PIN at once, with no waiting and no refresh.",
          },
          {
            kind: "improved",
            text: "The kiosk clock shows seconds when the screen has room.",
          },
          {
            kind: "improved",
            text: "The kiosk keeps to the screen: the page no longer scrolls, only a long list of names does. A phone works as the kiosk too, upright or on its side.",
          },
          {
            kind: "new",
            text: "Try the kiosk in the demo: from the kiosk feature on the website, or in the demo’s kiosk settings. The demo PIN is 1234.",
          },
          {
            kind: "fixed",
            text: "A kiosk added to the iPad Home Screen no longer hides its header under the status bar.",
          },
          {
            kind: "fixed",
            text: "A colleague's profile opens again from Home, Schedule, Timesheets and the Activity Log instead of “Profile not found”.",
          },
        ],
        summary:
          "The device at the entrance updates at once, and colleagues' profiles open again.",
        title: "Live kiosk",
      },
      sk: {
        items: [
          {
            kind: "improved",
            text: "Kiosk ukáže príchod, odchod, zmenu rozpisu alebo nový PIN hneď, bez čakania a bez obnovenia.",
          },
          {
            kind: "improved",
            text: "Hodiny na kiosku ukazujú aj sekundy, keď je na displeji miesto.",
          },
          {
            kind: "improved",
            text: "Kiosk drží veľkosť obrazovky: stránka sa neposúva, posúva sa len dlhý zoznam mien. Ako kiosk poslúži aj telefón, na výšku aj naležato.",
          },
          {
            kind: "new",
            text: "Kiosk si môžete vyskúšať v ukážke: na webe pri funkcii kiosku alebo v ukážke pri nastaveniach kiosku. Ukážkový PIN je 1234.",
          },
          {
            kind: "fixed",
            text: "Kiosk pridaný na plochu iPadu už nemá hlavičku schovanú pod stavovým riadkom.",
          },
          {
            kind: "fixed",
            text: "Profil kolegu z Domov, Rozpisu, Výkazov a Protokolu aktivít sa opäť otvorí namiesto hlášky „Profil sa nenašiel“.",
          },
        ],
        summary:
          "Zariadenie pri vchode sa aktualizuje hneď a profil kolegu sa opäť otvorí.",
        title: "Kiosk v reálnom čase",
      },
      uk: {
        items: [
          {
            kind: "improved",
            text: "Кіоск одразу показує прихід, відхід, зміну графіка чи новий PIN — без очікування й оновлення.",
          },
          {
            kind: "improved",
            text: "Годинник на кіоску показує й секунди, коли на екрані є місце.",
          },
          {
            kind: "improved",
            text: "Кіоск тримає розмір екрана: сторінка не прокручується, прокручується лише довгий список імен. Кіоском може бути й телефон — вертикально чи горизонтально.",
          },
          {
            kind: "new",
            text: "Кіоск можна спробувати в демо: на сайті біля функції кіоску або в демо в налаштуваннях кіоску. Демо-PIN — 1234.",
          },
          {
            kind: "fixed",
            text: "Кіоск, доданий на екран «Додому» iPad, більше не ховає шапку під рядком стану.",
          },
          {
            kind: "fixed",
            text: "Профіль колеги з Головної, Графіка, Табелів і Журналу дій знову відкривається замість «Профіль не знайдено».",
          },
        ],
        summary:
          "Пристрій біля входу оновлюється одразу, а профіль колеги знову відкривається.",
        title: "Кіоск у реальному часі",
      },
    },
    version: "1.16.3",
    created_at: "2026-12-16T12:00:00Z",
    updated_at: "2026-12-16T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    codename: null,
    published: true,
    released_on: "2026-12-16",
    texts: {
      cs: {
        items: [
          {
            kind: "new",
            text: "V Oznámeních je nová záložka Novinky: všechny aktualizace Shiftelly od verze 1.0.0 srozumitelně, od nejnovější. Číslo u záložky ukáže, co jste ještě neviděli.",
          },
          {
            kind: "new",
            text: "Novinky si přečte i kdokoli bez účtu na shiftella.app/updates; odkaz je v hlavičce a patičce webu.",
          },
          {
            kind: "new",
            text: "Klepnutím na verzi v Nastavení → O aplikaci, v menu nebo pod přihlašovací obrazovkou se otevřou Novinky.",
          },
          {
            kind: "improved",
            text: "Nápověda má nový návod k Novinkám a aktualizovaný návod ke kiosku.",
          },
          {
            kind: "fixed",
            text: "Návrat ze stránek Ochrana soukromí, Podmínky a Zpracování údajů už neukáže chybovou obrazovku.",
          },
          {
            kind: "fixed",
            text: "Hlavička webu se na tabletu vejde ve všech jazycích.",
          },
        ],
        summary: "Přehled všech aktualizací a pár oprav.",
        title: "Novinky přímo v aplikaci",
      },
      en: {
        items: [
          {
            kind: "new",
            text: "Announcements has a new What's new tab: every Shiftella update since 1.0.0 in plain words, newest first. A number on the tab shows what you haven't seen yet.",
          },
          {
            kind: "new",
            text: "Anyone can read it without an account at shiftella.app/updates; it is linked in the website header and footer.",
          },
          {
            kind: "new",
            text: "Tap the version in Settings → About, in the menu or under the sign-in screen to open What's new.",
          },
          {
            kind: "improved",
            text: "Help has a new article on What's new and an updated kiosk article.",
          },
          {
            kind: "fixed",
            text: "Going back from the Privacy, Terms and Data processing pages no longer shows the error screen.",
          },
          {
            kind: "fixed",
            text: "The website header fits on tablets in every language.",
          },
        ],
        summary: "Every update in one place, plus a few fixes.",
        title: "What's new, right in the app",
      },
      sk: {
        items: [
          {
            kind: "new",
            text: "V Oznamoch je nová záložka Novinky: všetky aktualizácie Shiftelly od verzie 1.0.0 zrozumiteľne, od najnovšej. Číslo pri záložke ukáže, čo ste ešte nevideli.",
          },
          {
            kind: "new",
            text: "Novinky si prečíta aj ktokoľvek bez účtu na shiftella.app/updates; odkaz je v hlavičke a päte webu.",
          },
          {
            kind: "new",
            text: "Ťuknutím na verziu v Nastaveniach → O aplikácii, v menu alebo pod prihlasovacou obrazovkou sa otvoria Novinky.",
          },
          {
            kind: "improved",
            text: "Pomocník má nový návod k Novinkám a aktualizovaný návod ku kiosku.",
          },
          {
            kind: "fixed",
            text: "Návrat zo stránok Ochrana súkromia, Podmienky a Spracúvanie údajov už neukáže chybovú obrazovku.",
          },
          {
            kind: "fixed",
            text: "Hlavička webu sa na tablete zmestí vo všetkých jazykoch.",
          },
        ],
        summary: "Prehľad všetkých aktualizácií a pár opráv.",
        title: "Novinky priamo v aplikácii",
      },
      uk: {
        items: [
          {
            kind: "new",
            text: "В Оголошеннях з'явилася вкладка «Що нового»: усі оновлення Shiftella від версії 1.0.0 зрозумілою мовою, від найновішого. Число на вкладці показує, чого ви ще не бачили.",
          },
          {
            kind: "new",
            text: "Будь-хто може прочитати її й без акаунта на shiftella.app/updates; посилання є в шапці та підвалі сайту.",
          },
          {
            kind: "new",
            text: "Натисніть на версію в Налаштуваннях → Про застосунок, у меню чи під екраном входу — відкриється «Що нового».",
          },
          {
            kind: "improved",
            text: "У Довідці є нова стаття про «Що нового» та оновлена стаття про кіоск.",
          },
          {
            kind: "fixed",
            text: "Повернення зі сторінок «Конфіденційність», «Умови» та «Обробка даних» більше не показує екран помилки.",
          },
          {
            kind: "fixed",
            text: "Шапка сайту вміщається на планшеті всіма мовами.",
          },
        ],
        summary: "Усі оновлення в одному місці та кілька виправлень.",
        title: "Що нового — просто в застосунку",
      },
    },
    version: "1.16.2",
    created_at: "2026-12-16T12:00:00Z",
    updated_at: "2026-12-16T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    codename: null,
    published: true,
    released_on: "2026-12-15",
    texts: {
      cs: {
        items: [
          {
            kind: "new",
            text: "Na přihlašovací obrazovce je odkaz „Použít tablet jako kiosk“. S příští aktualizací aplikace půjde v Androidu i na iPhonu načíst párovací QR kód.",
          },
          {
            kind: "new",
            text: "Kdo je na tabletu v seznamu a ještě nemá PIN, uvidí na Domů připomínku, ať si ho nastaví.",
          },
          {
            kind: "improved",
            text: "PIN pro kiosk je nově v Nastavení → Kiosk (dřív byl v profilu).",
          },
          {
            kind: "improved",
            text: "Kiosk má tlačítko pro obnovení a seznam lidí se načítá každou minutu, takže čerstvě nastavený PIN funguje hned.",
          },
          {
            kind: "improved",
            text: "Odchod jde zapsat minutu po příchodu (dřív za dvě) a kiosk vysvětlí, proč to ještě nejde.",
          },
          {
            kind: "fixed",
            text: "Otevírací doba na iPhonu: pole „Otevírá“ a „Zavírá“ se už nepřekrývají a prázdné pole ukazuje --:--.",
          },
        ],
        summary:
          "Snazší zprovoznění kiosku a připomínka PINu pro každého, kdo se zapisuje na tabletu.",
        title: "Vylepšený kiosk a opravy pro iPhone",
      },
      en: {
        items: [
          {
            kind: "new",
            text: "A “Use this tablet as a kiosk” link on the sign-in screen. With the next app update, the Android and iPhone apps can also scan the pairing QR code.",
          },
          {
            kind: "new",
            text: "A reminder on Home to set your kiosk PIN, for everyone listed on a tablet who has no PIN yet.",
          },
          {
            kind: "improved",
            text: "Your kiosk PIN is now in Settings → Kiosk (it used to be in your profile).",
          },
          {
            kind: "improved",
            text: "The kiosk has a refresh button and reloads the list of people every minute, so a PIN set a moment ago works right away.",
          },
          {
            kind: "improved",
            text: "You can clock out 1 minute after clocking in (it was 2), and the kiosk explains why when you tap too soon.",
          },
          {
            kind: "fixed",
            text: "Opening hours on iPhone: the Opens and Closes fields no longer overlap, and an empty field shows --:--.",
          },
        ],
        summary:
          "An easier kiosk set-up and a PIN reminder for everyone who clocks in on a tablet.",
        title: "Kiosk polish and iPhone fixes",
      },
      sk: {
        items: [
          {
            kind: "new",
            text: "Na prihlasovacej obrazovke je odkaz „Použiť tablet ako kiosk“. S ďalšou aktualizáciou aplikácie pôjde v Androide aj na iPhone naskenovať párovací QR kód.",
          },
          {
            kind: "new",
            text: "Kto je na tablete v zozname a ešte nemá PIN, uvidí na obrazovke Domov pripomienku, aby si ho nastavil.",
          },
          {
            kind: "improved",
            text: "PIN pre kiosk je teraz v Nastaveniach → Kiosk (predtým bol v profile).",
          },
          {
            kind: "improved",
            text: "Kiosk má tlačidlo na obnovenie a zoznam ľudí sa načítava každú minútu, takže práve nastavený PIN funguje hneď.",
          },
          {
            kind: "improved",
            text: "Odchod sa dá zapísať minútu po príchode (predtým po dvoch) a kiosk vysvetlí, prečo to ešte nejde.",
          },
          {
            kind: "fixed",
            text: "Otváracie hodiny na iPhone: polia „Otvára“ a „Zatvára“ sa už neprekrývajú a prázdne pole ukazuje --:--.",
          },
        ],
        summary:
          "Jednoduchšie spustenie kiosku a pripomienka PINu pre každého, kto sa zapisuje na tablete.",
        title: "Vylepšený kiosk a opravy pre iPhone",
      },
      uk: {
        items: [
          {
            kind: "new",
            text: "На екрані входу з’явилося посилання «Використати планшет як кіоск». З наступним оновленням застосунки для Android та iPhone зможуть і сканувати QR-код для під’єднання.",
          },
          {
            kind: "new",
            text: "Нагадування на Головній задати PIN для кіоску — для всіх, хто є у списку на планшеті, але ще не має PIN.",
          },
          {
            kind: "improved",
            text: "PIN для кіоску тепер у розділі «Налаштування → Кіоск» (раніше був у профілі).",
          },
          {
            kind: "improved",
            text: "У кіоску є кнопка оновлення, а список людей оновлюється щохвилини, тож щойно заданий PIN працює одразу.",
          },
          {
            kind: "improved",
            text: "Відмітити відхід можна через 1 хвилину після приходу (було 2), а якщо натиснути зарано, кіоск пояснить чому.",
          },
          {
            kind: "fixed",
            text: "Години роботи на iPhone: поля «Відкривається» і «Закривається» більше не накладаються, а порожнє поле показує --:--.",
          },
        ],
        summary:
          "Простіше налаштування кіоску й нагадування про PIN для всіх, хто відмічається на планшеті.",
        title: "Кращий кіоск і виправлення для iPhone",
      },
    },
    version: "1.16.1",
    created_at: "2026-12-15T12:00:00Z",
    updated_at: "2026-12-15T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    codename: "Hradec",
    published: true,
    released_on: "2026-12-15",
    texts: {
      cs: {
        items: [
          {
            kind: "new",
            text: "Druh úvazku: HPP, DPP nebo DPČ u každého člověka.",
          },
          {
            kind: "new",
            text: "Upozornění v rozpisu: směna delší než 12 hodin, DPP nad 300 hodin ročně, DPČ v průměru nad 20 hodin týdně, limity přesčasů a potvrzení, když zveřejňujete směny s krátkým předstihem.",
          },
          {
            kind: "new",
            text: "Přehled přečtení: kdo a kdy otevřel zveřejněný rozpis, s připomínkami a exportem do CSV.",
          },
          {
            kind: "new",
            text: "Dovolená na DPP a DPČ, počítaná tak, jak ji stanoví zákon.",
          },
          {
            kind: "new",
            text: "Příchod jen na Wi-Fi podniku: lze zapnout u každého místa, s výjimkami třeba pro kurýry. Odchod odjinud dál funguje a ve Výkazech je označený.",
          },
          {
            kind: "new",
            text: "Kiosk na sdíleném tabletu u vchodu: každý zapisuje příchod a odchod vlastním PINem a tablet může ukazovat, kdo je dnes v práci.",
          },
          {
            kind: "improved",
            text: "Podklady pro mzdy nově obsahují druh úvazku, přesčasy a hodiny na DPP a DPČ od 1. ledna.",
          },
          {
            kind: "improved",
            text: "Nové tarify: Team roste plynule s velikostí týmu a Free nově zahrnuje push oznámení a přehled odpracovaných hodin (jen pro čtení).",
          },
          {
            kind: "fixed",
            text: "Stránka Tým se zase vždy načte a na malých telefonech už se neořezává text.",
          },
        ],
        summary:
          "Rozpis upozorní na limity zákoníku práce, ale uložení ani zveřejnění nikdy nezablokuje.",
        title: "Zákoník práce v rozpisu směn",
      },
      en: {
        items: [
          {
            kind: "new",
            text: "Contract types: HPP, DPP or DPČ for each person.",
          },
          {
            kind: "new",
            text: "Rota warnings: shifts over 12 hours, DPP over 300 hours a year, DPČ over 20 hours a week on average, overtime limits, and a confirmation when you publish shifts at short notice.",
          },
          {
            kind: "new",
            text: "Rota read log: who has opened the published rota and when, with reminders and a CSV export.",
          },
          {
            kind: "new",
            text: "Vacation on DPP and DPČ, counted the way the law sets it.",
          },
          {
            kind: "new",
            text: "Clock-in only on the venue Wi-Fi: optional for each location, with exceptions for people such as couriers. Clocking out from elsewhere still works and is marked in Timesheets.",
          },
          {
            kind: "new",
            text: "Kiosk on a shared tablet at the entrance: everyone clocks in and out with a personal PIN, and the tablet can show who is at work today.",
          },
          {
            kind: "improved",
            text: "The payroll export (Podklady pro mzdy) adds the contract type, overtime and DPP / DPČ hours since 1 January.",
          },
          {
            kind: "improved",
            text: "Plans reworked: Team now grows smoothly with your team, and Free includes push notifications and a read-only hours overview.",
          },
          {
            kind: "fixed",
            text: "The Team page no longer fails to load, and no text is cut off on small phones.",
          },
        ],
        summary:
          "The rota warns about zákoník práce limits but never stops you from saving or publishing.",
        title: "Czech labour law in the rota",
      },
      sk: {
        items: [
          {
            kind: "new",
            text: "Typ pracovného pomeru: HPP, DPP alebo DPČ pri každom človeku.",
          },
          {
            kind: "new",
            text: "Upozornenia v rozpise: zmena dlhšia ako 12 hodín, DPP nad 300 hodín ročne, DPČ v priemere nad 20 hodín týždenne, limity nadčasov a potvrdenie, keď zverejňujete zmeny s krátkym predstihom.",
          },
          {
            kind: "new",
            text: "Prehľad prečítania: kto a kedy otvoril zverejnený rozpis, s pripomienkami a exportom do CSV.",
          },
          {
            kind: "new",
            text: "Dovolenka na DPP a DPČ, počítaná tak, ako ju určuje zákon.",
          },
          {
            kind: "new",
            text: "Príchod len na Wi-Fi podniku: dá sa zapnúť pri každom mieste, s výnimkami napríklad pre kuriérov. Odchod odinakiaľ naďalej funguje a vo Výkazoch je označený.",
          },
          {
            kind: "new",
            text: "Kiosk na zdieľanom tablete pri vchode: každý zapisuje príchod a odchod vlastným PINom a tablet môže ukazovať, kto je dnes v práci.",
          },
          {
            kind: "improved",
            text: "Podklady na mzdy teraz obsahujú typ pracovného pomeru, nadčasy a hodiny na DPP a DPČ od 1. januára.",
          },
          {
            kind: "improved",
            text: "Nové tarify: Team rastie plynulo s veľkosťou tímu a Free teraz zahŕňa push notifikácie a prehľad odpracovaných hodín (len na čítanie).",
          },
          {
            kind: "fixed",
            text: "Stránka Tím sa opäť vždy načíta a na malých telefónoch sa už text neorezáva.",
          },
        ],
        summary:
          "Rozpis upozorní na limity zákonníka práce, ale uloženie ani zverejnenie nikdy nezablokuje.",
        title: "Zákonník práce v rozpise zmien",
      },
      uk: {
        items: [
          {
            kind: "new",
            text: "Тип договору для кожної людини: HPP, DPP або DPČ.",
          },
          {
            kind: "new",
            text: "Попередження в графіку: зміни понад 12 годин, DPP понад 300 годин на рік, DPČ у середньому понад 20 годин на тиждень, ліміти понаднормових і підтвердження, коли ви публікуєте зміни в останню хвилину.",
          },
          {
            kind: "new",
            text: "Хто прочитав графік: хто і коли відкрив опублікований графік, з нагадуваннями й експортом у CSV.",
          },
          {
            kind: "new",
            text: "Відпустка на DPP і DPČ рахується так, як визначає закон.",
          },
          {
            kind: "new",
            text: "Прихід лише через Wi-Fi закладу: вмикається окремо для кожної локації, з винятками, наприклад, для кур’єрів. Відхід з іншого місця й далі працює і позначається в Табелях.",
          },
          {
            kind: "new",
            text: "Кіоск на спільному планшеті біля входу: кожен відмічає прихід і відхід власним PIN, а планшет може показувати, хто сьогодні на роботі.",
          },
          {
            kind: "improved",
            text: "Експорт «Дані для зарплати» (Podklady pro mzdy) тепер містить тип договору, понаднормові та години на DPP / DPČ з 1 січня.",
          },
          {
            kind: "improved",
            text: "Оновлені тарифи: Team тепер плавно росте разом із командою, а Free містить push-сповіщення й перегляд годин (лише для читання).",
          },
          {
            kind: "fixed",
            text: "Сторінка «Команда» знову завжди завантажується, а на маленьких телефонах текст більше не обрізається.",
          },
        ],
        summary:
          "Графік попереджає про ліміти zákoník práce, але ніколи не заважає зберегти чи опублікувати зміни.",
        title: "Чеське трудове право в графіку",
      },
    },
    version: "1.16.0",
    created_at: "2026-12-15T12:00:00Z",
    updated_at: "2026-12-15T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    codename: null,
    published: true,
    released_on: "2026-12-14",
    texts: {
      cs: {
        items: [
          {
            kind: "improved",
            text: "Ukázka se otevře uvnitř aplikace, ne ve vnějším prohlížeči.",
          },
          {
            kind: "improved",
            text: "Texty v ukázce jsou ve vašem jazyce.",
          },
          {
            kind: "fixed",
            text: "Lišta ukázky se vejde i na úzké telefony.",
          },
        ],
        summary: "Ukázka se otevře rovnou v aplikaci pro Android a iPhone.",
        title: "Ukázka přímo v aplikaci",
      },
      en: {
        items: [
          {
            kind: "improved",
            text: "The demo opens inside the app instead of an outside browser.",
          },
          {
            kind: "improved",
            text: "The demo’s sample texts follow your language.",
          },
          {
            kind: "fixed",
            text: "The demo bar fits narrow phones.",
          },
        ],
        summary: "The demo opens right in the Android and iPhone apps.",
        title: "The demo inside the app",
      },
      sk: {
        items: [
          {
            kind: "improved",
            text: "Ukážka sa otvorí vnútri aplikácie, nie vo vonkajšom prehliadači.",
          },
          {
            kind: "improved",
            text: "Texty v ukážke sú vo vašom jazyku.",
          },
          {
            kind: "fixed",
            text: "Lišta ukážky sa zmestí aj na úzke telefóny.",
          },
        ],
        summary: "Ukážka sa otvorí rovno v aplikácii pre Android a iPhone.",
        title: "Ukážka priamo v aplikácii",
      },
      uk: {
        items: [
          {
            kind: "improved",
            text: "Демо відкривається всередині застосунку, а не в окремому браузері.",
          },
          {
            kind: "improved",
            text: "Тексти в демо — вашою мовою.",
          },
          {
            kind: "fixed",
            text: "Панель демо вміщається на вузьких телефонах.",
          },
        ],
        summary:
          "Демо відкривається прямо в застосунках для Android та iPhone.",
        title: "Демо прямо в застосунку",
      },
    },
    version: "1.15.9",
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000006",
    codename: null,
    published: true,
    released_on: "2026-12-14",
    texts: {
      cs: {
        items: [
          {
            kind: "new",
            text: "Registrace navrhne opravu překlepu v doméně e-mailu („Nemysleli jste …@gmail.com?“).",
          },
          {
            kind: "improved",
            text: "Registrace, kterou nikdo do 7 dnů nepotvrdí, se smaže i s prázdnou organizací.",
          },
          {
            kind: "fixed",
            text: "Smyšlené adresy ukázkových lidí se už neukazují v seznamu Tým ani v profilech.",
          },
        ],
        summary: "Registrace pozná překlep v e-mailu.",
        title: "Méně chyb při registraci",
      },
      en: {
        items: [
          {
            kind: "new",
            text: "Sign-up suggests a fix for a mistyped e-mail domain (“Did you mean …@gmail.com?”).",
          },
          {
            kind: "improved",
            text: "A sign-up that is never confirmed is removed after 7 days, together with its empty organization.",
          },
          {
            kind: "fixed",
            text: "The made-up addresses of demo people are no longer shown in the Team list and profiles.",
          },
        ],
        summary: "Sign-up catches a mistyped e-mail address.",
        title: "Fewer sign-up mistakes",
      },
      sk: {
        items: [
          {
            kind: "new",
            text: "Registrácia navrhne opravu preklepu v doméne e-mailu („Nemysleli ste …@gmail.com?“).",
          },
          {
            kind: "improved",
            text: "Registrácia, ktorú nikto do 7 dní nepotvrdí, sa zmaže aj s prázdnou organizáciou.",
          },
          {
            kind: "fixed",
            text: "Vymyslené adresy ukážkových ľudí sa už nezobrazujú v zozname Tím ani v profiloch.",
          },
        ],
        summary: "Registrácia spozná preklep v e-maile.",
        title: "Menej chýb pri registrácii",
      },
      uk: {
        items: [
          {
            kind: "new",
            text: "Реєстрація пропонує виправити помилку в домені e-mail («Можливо, ви мали на увазі …@gmail.com?»).",
          },
          {
            kind: "improved",
            text: "Реєстрацію, яку не підтвердили за 7 днів, видаляємо разом із порожньою організацією.",
          },
          {
            kind: "fixed",
            text: "Вигадані адреси людей із демо більше не показуються у списку «Команда» та в профілях.",
          },
        ],
        summary: "Реєстрація помічає помилку в адресі e-mail.",
        title: "Менше помилок під час реєстрації",
      },
    },
    version: "1.15.8",
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  },
];
