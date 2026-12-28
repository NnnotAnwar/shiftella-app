import type { HelpArticle } from '../types';

export const accountArticles: HelpArticle[] = [
    {
        id: 'profile-account',
        topic: 'account',
        route: '/profile',
        routeLabel: 'nav.profile',
        content: {
            en: {
                title: 'Profile, username and password',
                summary: 'Change how you sign in, your name and how the app looks.',
                steps: [
                    'Open {{nav.profile}} → {{profile.edit}}. You can change your {{profile.editor.username}} once every 7 days.',
                    'Under {{profile.editor.contacts}} you can add your phone and Telegram. Everyone in your organization can call or write to you with one tap. You find other people’s contacts under {{nav.colleagues}}; managers see them in {{nav.team}}.',
                    'Your name is changed by an admin: use {{profile.editor.requestNameChange}} and you get a notification with the answer.',
                    'Forgot your password? On the sign-in screen tap {{auth.forgotLink}} and follow the email (it works with your email address, not the username).',
                    '{{nav.settings}} sets {{settings.language}}, {{settings.theme}}, {{settings.colorScheme}} and {{settings.timeFormat}}.',
                ],
                keywords: 'profile account phone number telegram contact call username login name change password forgot reset language theme dark mode colour time format 24h',
            },
            cs: {
                title: 'Profil, uživatelské jméno a heslo',
                summary: 'Změňte, jak se přihlašujete, své jméno a vzhled aplikace.',
                steps: [
                    'Otevřete {{nav.profile}} → {{profile.edit}}. {{profile.editor.username}} můžete změnit jednou za 7 dní.',
                    'V části {{profile.editor.contacts}} můžete přidat telefon a Telegram. Všichni v organizaci vám pak jedním klepnutím zavolají nebo napíšou. Kontakty ostatních najdete v části {{nav.colleagues}}, vedoucí v části {{nav.team}}.',
                    'Jméno mění admin: použijte {{profile.editor.requestNameChange}} a odpověď vám přijde v upozornění.',
                    'Zapomněli jste heslo? Na přihlašovací obrazovce klepněte na {{auth.forgotLink}} a pokračujte podle e-mailu (funguje s e-mailem, ne s uživatelským jménem).',
                    'V sekci {{nav.settings}} nastavíte {{settings.language}}, {{settings.theme}}, {{settings.colorScheme}} a {{settings.timeFormat}}.',
                ],
                keywords: 'profil ucet telefon cislo telegram kontakt zavolat uzivatelske jmeno prihlaseni zmena jmena heslo zapomenute obnovit jazyk motiv tmavy rezim barva format casu',
            },
            sk: {
                title: 'Profil, používateľské meno a heslo',
                summary: 'Zmeňte, ako sa prihlasujete, svoje meno a vzhľad aplikácie.',
                steps: [
                    'Otvorte {{nav.profile}} → {{profile.edit}}. {{profile.editor.username}} môžete zmeniť raz za 7 dní.',
                    'V časti {{profile.editor.contacts}} môžete pridať telefón a Telegram. Všetci v organizácii vám potom jedným ťuknutím zavolajú alebo napíšu. Kontakty ostatných nájdete v časti {{nav.colleagues}}, vedúci v časti {{nav.team}}.',
                    'Meno mení admin: použite {{profile.editor.requestNameChange}} a odpoveď vám príde v upozornení.',
                    'Zabudli ste heslo? Na prihlasovacej obrazovke ťuknite na {{auth.forgotLink}} a pokračujte podľa e-mailu (funguje s e-mailom, nie s používateľským menom).',
                    'V sekcii {{nav.settings}} nastavíte {{settings.language}}, {{settings.theme}}, {{settings.colorScheme}} a {{settings.timeFormat}}.',
                ],
                keywords: 'profil ucet telefon cislo telegram kontakt zavolat pouzivatelske meno prihlasenie zmena mena heslo zabudnute obnovit jazyk motiv tmavy rezim farba format casu',
            },
            uk: {
                title: 'Профіль, ім’я користувача та пароль',
                summary: 'Змініть спосіб входу, своє ім’я та вигляд застосунку.',
                steps: [
                    'Відкрийте {{nav.profile}} → {{profile.edit}}. {{profile.editor.username}} можна змінювати раз на 7 днів.',
                    'У розділі {{profile.editor.contacts}} можна додати телефон і Telegram. Усі в організації зможуть подзвонити вам чи написати одним дотиком. Контакти інших — у розділі {{nav.colleagues}}, для керівників — у розділі {{nav.team}}.',
                    'Ім’я змінює адміністратор: скористайтеся кнопкою {{profile.editor.requestNameChange}}, і відповідь надійде у сповіщенні.',
                    'Забули пароль? На екрані входу натисніть {{auth.forgotLink}} і дійте за листом (працює з e-mail, а не з іменем користувача).',
                    'У розділі {{nav.settings}} задаються {{settings.language}}, {{settings.theme}}, {{settings.colorScheme}} та {{settings.timeFormat}}.',
                ],
                keywords: 'профіль обліковий запис телефон номер telegram контакт подзвонити ім’я користувача вхід зміна імені пароль забув відновити мова тема темний режим колір формат часу',
            },
        },
    },
    {
        id: 'gdpr',
        topic: 'account',
        route: '/settings',
        routeLabel: 'nav.settings',
        content: {
            en: {
                title: 'Your data: export or delete your account',
                summary: 'Download everything we hold about you, or erase it.',
                steps: [
                    'Open {{nav.settings}} → {{settings.dataPrivacy}}.',
                    '{{settings.exportData}} downloads all your data as a JSON file.',
                    '{{settings.deleteAccount}} permanently erases your account with your shifts, schedule and time off. It cannot be undone.',
                    'While others are still in the team, the Head Admin must first make someone else Head Admin, and the last admin must first make someone else an admin.',
                ],
                tip: 'How we handle data is described in the {{settings.privacy}}.',
                keywords: 'gdpr privacy data export download json delete account erase remove right to be forgotten personal data',
            },
            cs: {
                title: 'Vaše data: export nebo smazání účtu',
                summary: 'Stáhněte vše, co o vás máme, nebo to vymažte.',
                steps: [
                    'Otevřete {{nav.settings}} → {{settings.dataPrivacy}}.',
                    '{{settings.exportData}} stáhne všechna vaše data jako soubor JSON.',
                    '{{settings.deleteAccount}} natrvalo vymaže váš účet i se směnami, rozpisem a volnem. Nejde to vrátit.',
                    'Dokud jsou v týmu další lidé, hlavní admin musí nejdřív udělat hlavním adminem někoho jiného a poslední admin musí nejdřív udělat adminem někoho jiného.',
                ],
                tip: 'Jak s daty zacházíme, popisují {{settings.privacy}}.',
                keywords: 'gdpr soukromi osobni udaje data export stahnout json smazat ucet vymazat odstranit pravo byt zapomenut',
            },
            sk: {
                title: 'Vaše údaje: export alebo zmazanie účtu',
                summary: 'Stiahnite všetko, čo o vás máme, alebo to vymažte.',
                steps: [
                    'Otvorte {{nav.settings}} → {{settings.dataPrivacy}}.',
                    '{{settings.exportData}} stiahne všetky vaše údaje ako súbor JSON.',
                    '{{settings.deleteAccount}} natrvalo vymaže váš účet aj so zmenami, rozpisom a voľnom. Nedá sa to vrátiť.',
                    'Kým sú v tíme ďalší ľudia, hlavný admin musí najprv urobiť hlavným adminom niekoho iného a posledný admin musí najprv urobiť adminom niekoho iného.',
                ],
                tip: 'Ako s údajmi zaobchádzame, opisujú {{settings.privacy}}.',
                keywords: 'gdpr sukromie osobne udaje data export stiahnut json zmazat ucet vymazat odstranit pravo na zabudnutie',
            },
            uk: {
                title: 'Ваші дані: експорт або видалення облікового запису',
                summary: 'Завантажте все, що ми про вас зберігаємо, або видаліть це.',
                steps: [
                    'Відкрийте {{nav.settings}} → {{settings.dataPrivacy}}.',
                    '{{settings.exportData}} завантажує всі ваші дані як файл JSON.',
                    '{{settings.deleteAccount}} назавжди видаляє ваш обліковий запис разом зі змінами, графіком і вихідними. Скасувати це не можна.',
                    'Поки в команді є інші люди, головний адмін має спершу призначити головним адміном когось іншого, а останній адмін — призначити адміном когось іншого.',
                ],
                tip: 'Як ми поводимося з даними, описано в документі {{settings.privacy}}.',
                keywords: 'gdpr приватність персональні дані експорт завантажити json видалити обліковий запис стерти право на забуття',
            },
        },
    },
];
