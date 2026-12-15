/**
 * The newest What's new posts for the fake backend (demo, screenshots, e2e) —
 * a snapshot of the `app_updates` rows the migration seeds. Not the source of
 * truth: production posts live in the database.
 */
export const DEMO_APP_UPDATES = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    version: "1.16.1",
    released_on: "2026-12-15",
    codename: null,
    published: true,
    texts: {
      cs: {
        title: "Vylepšený kiosk a opravy pro iPhone",
        summary:
          "Snazší zprovoznění kiosku a připomínka PINu pro každého, kdo se zapisuje na tabletu.",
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
      },
      en: {
        title: "Kiosk polish and iPhone fixes",
        summary:
          "An easier kiosk set-up and a PIN reminder for everyone who clocks in on a tablet.",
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
      },
      sk: {
        title: "Vylepšený kiosk a opravy pre iPhone",
        summary:
          "Jednoduchšie spustenie kiosku a pripomienka PINu pre každého, kto sa zapisuje na tablete.",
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
      },
      uk: {
        title: "Кращий кіоск і виправлення для iPhone",
        summary:
          "Простіше налаштування кіоску й нагадування про PIN для всіх, хто відмічається на планшеті.",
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
      },
    },
    created_at: "2026-12-15T12:00:00Z",
    updated_at: "2026-12-15T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    version: "1.16.0",
    released_on: "2026-12-15",
    codename: "Hradec",
    published: true,
    texts: {
      cs: {
        title: "Zákoník práce v rozpisu směn",
        summary:
          "Rozpis upozorní na limity zákoníku práce, ale uložení ani zveřejnění nikdy nezablokuje.",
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
      },
      en: {
        title: "Czech labour law in the rota",
        summary:
          "The rota warns about zákoník práce limits but never stops you from saving or publishing.",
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
      },
      sk: {
        title: "Zákonník práce v rozpise zmien",
        summary:
          "Rozpis upozorní na limity zákonníka práce, ale uloženie ani zverejnenie nikdy nezablokuje.",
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
      },
      uk: {
        title: "Чеське трудове право в графіку",
        summary:
          "Графік попереджає про ліміти zákoník práce, але ніколи не заважає зберегти чи опублікувати зміни.",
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
      },
    },
    created_at: "2026-12-15T12:00:00Z",
    updated_at: "2026-12-15T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    version: "1.15.9",
    released_on: "2026-12-14",
    codename: null,
    published: true,
    texts: {
      cs: {
        title: "Ukázka přímo v aplikaci",
        summary: "Ukázka se otevře rovnou v aplikaci pro Android a iPhone.",
        items: [
          {
            kind: "improved",
            text: "Ukázka se otevře uvnitř aplikace, ne ve vnějším prohlížeči.",
          },
          { kind: "improved", text: "Texty v ukázce jsou ve vašem jazyce." },
          { kind: "fixed", text: "Lišta ukázky se vejde i na úzké telefony." },
        ],
      },
      en: {
        title: "The demo inside the app",
        summary: "The demo opens right in the Android and iPhone apps.",
        items: [
          {
            kind: "improved",
            text: "The demo opens inside the app instead of an outside browser.",
          },
          {
            kind: "improved",
            text: "The demo’s sample texts follow your language.",
          },
          { kind: "fixed", text: "The demo bar fits narrow phones." },
        ],
      },
      sk: {
        title: "Ukážka priamo v aplikácii",
        summary: "Ukážka sa otvorí rovno v aplikácii pre Android a iPhone.",
        items: [
          {
            kind: "improved",
            text: "Ukážka sa otvorí vnútri aplikácie, nie vo vonkajšom prehliadači.",
          },
          { kind: "improved", text: "Texty v ukážke sú vo vašom jazyku." },
          {
            kind: "fixed",
            text: "Lišta ukážky sa zmestí aj na úzke telefóny.",
          },
        ],
      },
      uk: {
        title: "Демо прямо в застосунку",
        summary:
          "Демо відкривається прямо в застосунках для Android та iPhone.",
        items: [
          {
            kind: "improved",
            text: "Демо відкривається всередині застосунку, а не в окремому браузері.",
          },
          { kind: "improved", text: "Тексти в демо — вашою мовою." },
          {
            kind: "fixed",
            text: "Панель демо вміщається на вузьких телефонах.",
          },
        ],
      },
    },
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    version: "1.15.8",
    released_on: "2026-12-14",
    codename: null,
    published: true,
    texts: {
      cs: {
        title: "Méně chyb při registraci",
        summary: "Registrace pozná překlep v e-mailu.",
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
      },
      en: {
        title: "Fewer sign-up mistakes",
        summary: "Sign-up catches a mistyped e-mail address.",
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
      },
      sk: {
        title: "Menej chýb pri registrácii",
        summary: "Registrácia spozná preklep v e-maile.",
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
      },
      uk: {
        title: "Менше помилок під час реєстрації",
        summary: "Реєстрація помічає помилку в адресі e-mail.",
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
      },
    },
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    version: "1.15.7",
    released_on: "2026-12-14",
    codename: null,
    published: true,
    texts: {
      cs: {
        title: "Ukázka z přihlašovací obrazovky",
        summary: "Prohlédněte si Shiftellu bez účtu.",
        items: [
          {
            kind: "new",
            text: "Na přihlašovací obrazovce je odkaz „Otevřít ukázku“.",
          },
        ],
      },
      en: {
        title: "Open the demo from the sign-in screen",
        summary: "Look around Shiftella without an account.",
        items: [
          {
            kind: "new",
            text: "An “Open the demo” link on the sign-in screen.",
          },
        ],
      },
      sk: {
        title: "Ukážka z prihlasovacej obrazovky",
        summary: "Pozrite si Shiftellu bez účtu.",
        items: [
          {
            kind: "new",
            text: "Na prihlasovacej obrazovke je odkaz „Otvoriť ukážku“.",
          },
        ],
      },
      uk: {
        title: "Демо з екрана входу",
        summary: "Подивіться Shiftella без облікового запису.",
        items: [
          {
            kind: "new",
            text: "На екрані входу з’явилося посилання «Відкрити демо».",
          },
        ],
      },
    },
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000006",
    version: "1.15.4",
    released_on: "2026-12-13",
    codename: null,
    published: true,
    texts: {
      cs: {
        title: "Bezpečnější pozvánky a přihlášení",
        summary: "Zabezpečení, o které se nemusíte starat.",
        items: [
          {
            kind: "improved",
            text: "Odkazy v pozvánkách vedou jen na stránku Shiftelly a počet pozvánek v krátkém čase je omezený.",
          },
          {
            kind: "improved",
            text: "Přihlášení uživatelským jménem je lépe chráněné proti hádání.",
          },
        ],
      },
      en: {
        title: "Safer invites and sign-in",
        summary: "Security improvements you don’t have to do anything about.",
        items: [
          {
            kind: "improved",
            text: "Invite links lead only to Shiftella’s own page, and the number of invites in a short time is limited.",
          },
          {
            kind: "improved",
            text: "Sign-in with a username is better protected against guessing.",
          },
        ],
      },
      sk: {
        title: "Bezpečnejšie pozvánky a prihlásenie",
        summary: "Zabezpečenie, o ktoré sa nemusíte starať.",
        items: [
          {
            kind: "improved",
            text: "Odkazy v pozvánkach vedú len na stránku Shiftelly a počet pozvánok v krátkom čase je obmedzený.",
          },
          {
            kind: "improved",
            text: "Prihlásenie používateľským menom je lepšie chránené proti hádaniu.",
          },
        ],
      },
      uk: {
        title: "Безпечніші запрошення та вхід",
        summary: "Покращення безпеки, про які не треба нічого робити.",
        items: [
          {
            kind: "improved",
            text: "Посилання в запрошеннях ведуть лише на сторінку Shiftella, а кількість запрошень за короткий час обмежена.",
          },
          {
            kind: "improved",
            text: "Вхід за ім’ям користувача краще захищений від підбору.",
          },
        ],
      },
    },
    created_at: "2026-12-13T12:00:00Z",
    updated_at: "2026-12-13T12:00:00Z",
  },
];
