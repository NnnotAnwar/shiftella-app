import { f, i, n, type UpdateTexts } from './types';

/** Novinky — čeština. Stejné verze a pořadí položek jako ostatní jazyky. */
export const POSTS: UpdateTexts = {
    '1.16.1': {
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
    '1.16.0': {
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
    '1.15.9': {
        title: 'Ukázka přímo v aplikaci',
        summary: 'Ukázka se otevře rovnou v aplikaci pro Android a iPhone.',
        items: [
            i('Ukázka se otevře uvnitř aplikace, ne ve vnějším prohlížeči.'),
            i('Texty v ukázce jsou ve vašem jazyce.'),
            f('Lišta ukázky se vejde i na úzké telefony.'),
        ],
    },
    '1.15.8': {
        title: 'Méně chyb při registraci',
        summary: 'Registrace pozná překlep v e-mailu.',
        items: [
            n('Registrace navrhne opravu překlepu v doméně e-mailu („Nemysleli jste …@gmail.com?“).'),
            i('Registrace, kterou nikdo do 7 dnů nepotvrdí, se smaže i s prázdnou organizací.'),
            f('Smyšlené adresy ukázkových lidí se už neukazují v seznamu Tým ani v profilech.'),
        ],
    },
    '1.15.7': {
        title: 'Ukázka z přihlašovací obrazovky',
        summary: 'Prohlédněte si Shiftellu bez účtu.',
        items: [n('Na přihlašovací obrazovce je odkaz „Otevřít ukázku“.')],
    },
    '1.15.4': {
        title: 'Bezpečnější pozvánky a přihlášení',
        summary: 'Zabezpečení, o které se nemusíte starat.',
        items: [
            i('Odkazy v pozvánkách vedou jen na stránku Shiftelly a počet pozvánek v krátkém čase je omezený.'),
            i('Přihlášení uživatelským jménem je lépe chráněné proti hádání.'),
        ],
    },
    '1.15.2': {
        title: 'Filtr podle role a tlačítko obnovit',
        summary: 'Rychleji najdete správné lidi a obrazovku obnovíte jedním klepnutím.',
        items: [
            n('Filtr podle role v Týmu, Rozpisu a Výkazech, včetně lidí bez role.'),
            n('Tlačítko obnovit v záhlaví na telefonu a v postranním panelu znovu načte vše na obrazovce.'),
            f('Rozbalovací nabídky zůstávají na obrazovce: u spodního okraje se otevřou nahoru a v dialozích se posouvají.'),
        ],
    },
    '1.15.1': {
        title: 'Lepší na telefonu',
        summary: 'Karty místo širokých tabulek a průvodce pro nové organizace.',
        items: [
            i('Telefony: karty místo širokých tabulek, nic neujíždí do strany a výběr měsíce se vejde.'),
            i('Nová organizace bez místa dostane návod, jak přidat první, a zaměstnanci vidí, proč se zatím nemůžou zapsat.'),
            i('Údaje o firmě (IČO) jsou na jednom místě.'),
            n('Anonymní počítání otevření aplikace, bez osobních údajů — popsané v zásadách ochrany osobních údajů.'),
        ],
    },
    '1.15.0': {
        title: 'Připraveno na placené tarify',
        summary: 'Platby jsou připravené na konec bezplatné bety. Během bety se nic neplatí.',
        items: [
            n('Před změnou tarifu uvidíte přesnou částku, kterou karta dnes zaplatí.'),
            n('Platební stránky a faktury jsou ve vašem jazyce.'),
            n('E-maily o zkušební době a o neúspěšné platbě.'),
            n('Obchodní podmínky placené služby a smlouva o zpracování osobních údajů na webu.'),
            i('Smazání posledního účtu zruší předplatné, takže prázdná organizace nikdy neplatí.'),
        ],
    },
    '1.14.11': {
        title: 'Stránka o smazání účtu',
        summary: 'Jak smazat účet, vysvětleno na jedné stránce.',
        items: [
            n('Stránka shiftella.app/delete-account vysvětluje, jak smazat účet v aplikaci nebo e-mailem.'),
            i('Aplikace pro Android je připravená pro Google Play.'),
            f('Telefony: popisek „přejeďte pro ukončení směny“ už se neschovává pod tlačítko.'),
        ],
    },
    '1.14.10': {
        title: 'Přehlednější Domů na telefonu',
        summary: 'Drobné opravy na obrazovce Domů.',
        items: [
            f('Karty poznámky ke směně a předávky mají na telefonu celé nadpisy.'),
            i('Pozdrav vypisuje měsíc slovem.'),
        ],
    },
    '1.14.9': {
        title: 'Ukázka, která opravdu funguje',
        summary: 'Akce v ukázce se teď projeví.',
        items: [f('V ukázce se schválení výměny nebo žádosti, zveřejnění rozpisu i úpravy výkazů opravdu projeví.')],
    },
    '1.14.8': {
        title: 'Plynulejší na telefonu a tabletu',
        summary: 'Nic nepřetéká z karet a pohyb je klidnější.',
        items: [
            f('Telefony a tablety: nic už nepřetéká z karet a tlačítka s ikonami jsou na malých obrazovkách kompaktní.'),
            i('Plynulejší pohyb: panely vyjíždějí zdola, zavírání se rozplyne a systémové nastavení „omezit pohyb“ platí všude.'),
        ],
    },
    '1.14.7': {
        title: 'Opravy ukázky a soukromí',
        summary: 'Ukázka funguje každý den a písma jsou z našeho serveru.',
        items: [
            f('Ukázka funguje každý den v měsíci (na konci měsíce byla prázdná).'),
            i('Písma se načítají ze shiftella.app, bez požadavků na Google Fonts.'),
        ],
    },
    '1.14.6': {
        title: 'Opravený odkaz na ukázku',
        summary: 'Rychlá oprava odkazu na ukázku.',
        items: [f('„Prohlédnout ukázku“ zase otevře ukázku, ne úvodní stránku.')],
    },
    '1.14.5': {
        title: 'Vyzkoušejte Shiftellu v prohlížeči',
        summary: 'Celá aplikace na vzorové kavárně, nic se neukládá.',
        items: [
            n('Ukázka na shiftella.app/demo: celá aplikace na ukázkové kavárně, nic se neukládá a po zavření záložky zmizí.'),
            i('Přepínač jazyků ukazuje CZ / EN / SK / UA.'),
            i('Kontrolní seznam pro začátek jde skrýt na chvíli nebo natrvalo.'),
        ],
    },
    '1.14.4': {
        title: 'Nový náhled odkazu',
        summary: 'Nový obrázek, když sdílíte shiftella.app.',
        items: [i('Nový náhledový obrázek při sdílení odkazu na shiftella.app a čerstvý snímek aplikace na webu.')],
    },
    '1.14.3': {
        title: 'Nové zásady ochrany osobních údajů',
        summary: 'Srozumitelnější zásady ve čtyřech jazycích.',
        items: [n('Nové zásady ochrany osobních údajů v češtině, angličtině, slovenštině a ukrajinštině: kdo zpracovává jaké údaje, jak dlouho a jaká máte práva.')],
    },
    '1.14.2': {
        title: 'Bezpečnostní aktualizace',
        summary: 'Férovější zápis docházky a lépe chráněné účty.',
        items: [
            i('Příchod a odchod se zapisují podle času serveru, takže začátek směny nejde dodatečně posunout.'),
            i('Po příliš mnoha špatných heslech se přihlášení na 15 minut pozastaví.'),
            i('Heslo musí mít aspoň 8 znaků.'),
            i('Podpora je všude na adrese support@shiftella.app.'),
        ],
    },
    '1.14.1': {
        title: 'Opravy pro iPad',
        summary: 'Drobné opravy rozložení na tabletech.',
        items: [
            f('Tablety: aplikace už nezasahuje pod stavový řádek iPadu.'),
            f('Řádky v postranním panelu mají všude stejné rozestupy.'),
        ],
    },
    '1.14.0': {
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
        ],
    },
    '1.13.0': {
        title: 'Telegram, kalendář a import',
        summary: 'Směny v Telegramu i ve vašem kalendáři a celý tým naimportovaný z Excelu.',
        items: [
            n('Telegram bot @shiftella_bot: vaše směny, dnešek, hodiny a oznámení, vedoucí mohou schvalovat žádosti. Posílá také kopii každého oznámení.'),
            n('Odběr kalendáře: zveřejněné směny a schválené volno v kalendáři Google, Apple nebo Outlook.'),
            n('Import lidí z Excelu nebo CSV, s náhledem ještě před odesláním pozvánek.'),
            n('Nový web shiftella.app s přehledem funkcí, tarifů a odpověďmi na časté otázky.'),
        ],
    },
    '1.12.0': {
        title: 'Ahoj, Shiftello',
        summary: 'Z Planuj Směny je Shiftella, na adrese shiftella.app.',
        items: [
            n('Nové jméno, logo i adresa: shiftella.app.'),
            n('Tarify Free, Team a Business. Každá nová organizace si může Business vyzkoušet zdarma.'),
            i('Přihlášení: obnovení zapomenutého hesla, jasný krok „potvrďte e-mail“, kontrola polí při psaní a upozornění na Caps Lock.'),
            i('Nový domov na vlastním serveru v Německu (EU).'),
        ],
    },
    '1.11.0': {
        title: 'Vlastní role a výměny směn',
        summary: 'Majitelé se můžou registrovat, role si určíte sami a každá akce je zaznamenaná.',
        items: [
            n('Registrace majitele: založte si účet a organizaci a stanete se jejím hlavním správcem.'),
            n('Vlastní role s libovolným názvem a barvou a právy po oblastech (rozpis, výkazy, žádosti, oznámení, tým, mzdy, místa…).'),
            n('Výměny směn: nabídnete směnu, kolega ji vezme a vedoucí výměnu schválí.'),
            n('Nové žádosti: o roli, o cokoli jiného, nebo stížnost — klidně anonymně.'),
            n('Čtyři oči: nikdo neschvaluje vlastní žádost.'),
            n('Pravidla odpočinku podle zákoníku práce: upozornění na méně než 11 hodin mezi směnami a víc než 6 dní v řadě.'),
            i('Protokol aktivit zaznamená každou akci: příchody, rozpis, žádosti, výměny, oznámení, role a další.'),
            i('Otevírací doba místa se ukazuje v mřížce rozpisu a směny mimo ni jsou označené.'),
            f('Moje hodiny už se neposouvají do prázdna a stránky se otevírají nahoře.'),
        ],
    },
    '1.10.0': {
        title: 'Nový vzhled a jasné role',
        summary: 'Svěží design celé aplikace a nástroje pro plánování rozpisu.',
        items: [
            n('Nový kompaktní „skleněný“ design na všech stránkách, s laděným tmavým režimem.'),
            n('Role: správci plánují a rozhodují, vedoucí vidí rozpis, výkazy a žádosti týmu, ale nic nemění.'),
            n('Žádosti na jednom místě: schválit, nebo zamítnout s důvodem, který člověk uvidí; vlastní čekající žádost můžete stáhnout.'),
            n('Potvrzování směn, dostupnost (dny, kdy nemůžete), cílové obsazení a volné směny k převzetí.'),
            n('Šablony směn a štětec pro malování směn v mřížce.'),
            n('Upozornění, když plánujete někoho na státní svátek.'),
            n('Oznámení: zveřejnit, připnout, upravit, s push oznámením a odznakem nepřečtených.'),
            n('Nastavení místa: otevírací doba a přestávka.'),
            i('Moje hodiny: plán na měsíc a graf hodin v průběhu měsíce, v porovnání s minulým měsícem.'),
            i('Spodní lišta na telefonu se řídí vaší rolí.'),
            f('Dialogy už nezůstávají pod rozmazanými panely a „Začít směnu“ bez místa zase ukáže nápovědu.'),
        ],
    },
    '1.9.0': {
        title: 'Rozpis směn',
        summary: 'Naplánujte směny na celý měsíc a zveřejněte je, až budou hotové.',
        items: [
            n('Mřížka rozpisu (lidé × dny, jako papírový rozpis) a měsíční kalendář pro každé místo.'),
            n('Koncept a zveřejnění: lidé vidí jen zveřejněné směny.'),
            n('Kopírovat minulý měsíc, rychlé vyplnění krátkého a dlouhého týdne, písmena míst a součet hodin u každého.'),
            n('Volno: dovolená, nemoc a jiná nepřítomnost, se žádostmi a schvalováním.'),
            n('Oznámení o zveřejnění a změně směn a upozornění, když někdo nepřijde na směnu.'),
            n('Exporty, které vypadají jako obrazovka, a karta „další směna“ na Domů.'),
            n('Volitelný zámek aplikace přes Face ID nebo otisk prstu, sbalitelný postranní panel a upozornění na výpadek připojení.'),
        ],
    },
    '1.8.0': {
        title: 'Push oznámení',
        summary: 'Oznámení v telefonu a pohodlnější začátek a konec směny.',
        items: [
            n('Push oznámení o změnách směn, účtu a žádostech, s vypínačem pro každý druh v Nastavení.'),
            n('Živý časovač „na směně“ a ukončení směny přejetím na telefonu.'),
            i('Nový vzhled žádostí a tlačítko Zpět po rozhodnutí.'),
            i('Tlačítka a texty mají lepší kontrast ve všech barevných schématech.'),
            f('Když vedoucí upraví minulou směnu, vaše aktuální směna už neskončí.'),
            f('Směny se řadí podle vašeho místního měsíce.'),
        ],
    },
    '1.7.5': {
        title: 'Jako nativní aplikace',
        summary: 'Tlačítko zpět, obnovení stažením a vibrace na telefonu.',
        items: [
            n('Stažením dolů na Domů obrazovku obnovíte.'),
            n('Jemné vibrace při začátku a konci směny a výběru místa.'),
            i('Tlačítko zpět na telefonu nejdřív zavře otevřený panel nebo dialog.'),
            i('Tabulky se při načítání ukazují v klidném zástupném tvaru místo kolečka.'),
        ],
    },
    '1.7.4': {
        title: 'Nová nabídka Více',
        summary: 'Vše na telefonu v jedné přehledné nabídce.',
        items: [
            n('Nabídka Více na telefonu je rozdělená do sekcí, s rychlými přepínači motivu a jazyka.'),
            f('Uložení jména nebo uživatelského jména na telefonu už aplikaci znovu nenačte.'),
            f('Exporty na telefonu otevřou nabídku sdílení, pro PDF, CSV i Excel.'),
            f('Verze aplikace v Nastavení je správná.'),
        ],
    },
    '1.7.3': {
        title: 'Hledání všeho',
        summary: 'Na libovolnou stránku nebo místo za vteřinu.',
        items: [n('Hledání přes ⌘K / Ctrl K nebo ikonu lupy na telefonu: skok na libovolnou stránku nebo místo.')],
    },
    '1.7.2': {
        title: 'Vyladění aplikace v telefonu',
        summary: 'Drobnosti, díky kterým je aplikace v telefonu jako doma.',
        items: [
            n('Světlá a tmavá úvodní obrazovka.'),
            i('Tlačítko zpět v Androidu a klávesnice se chovají tak, jak čekáte.'),
            i('Exporty jdou sdílet přímo z telefonu.'),
            f('Pole hledání ve správě používá běžnou velikost písma.'),
        ],
    },
    '1.7.0': {
        title: 'Nová navigace a výběr místa',
        summary: 'Úhlednější postranní panel a rychlejší výběr místa.',
        items: [
            n('Postranní panel je rozdělený na Práce, Správa a Systém.'),
            n('Nový výběr místa s posledními místy nahoře a hledáním, na počítači jako vyskakovací okno, na telefonu jako panel.'),
            i('Domů ukazuje jen místa, kde teď někdo pracuje.'),
        ],
    },
    '1.6.6': {
        title: 'Postranní panel s vaším místem',
        summary: 'Aktuální místo a seznam míst přímo v postranním panelu.',
        items: [
            n('Postranní panel ukazuje, kde jste na směně, a jde z něj zapsat příchod nebo změnit místo.'),
            i('Kompaktnější postranní panel.'),
        ],
    },
    '1.6.5': {
        title: 'Rychlejší načítání',
        summary: 'Aplikace startuje rychleji.',
        items: [i('Aplikace se načítá rychleji a aktualizace stahují méně dat.')],
    },
    '1.6.4': {
        title: 'Data ve vašem jazyce',
        summary: 'Názvy měsíců a dnů podle jazyka aplikace.',
        items: [
            i('Názvy měsíců a dnů v týdnu se všude řídí jazykem aplikace, i v exportech.'),
            i('Hodiny v záhlaví respektují nastavení 12 / 24 hodin.'),
        ],
    },
    '1.6.3': {
        title: 'Opravy postranního panelu',
        summary: 'Drobné opravy v postranním panelu.',
        items: [
            f('Přepnutí jazyka už nezdvojí položku v postranním panelu.'),
            f('Dlouhý seznam míst se správně posouvá.'),
        ],
    },
    '1.6.2': {
        title: 'Formát 12 / 24 hodin všude',
        summary: 'Váš formát času platí v celé aplikaci.',
        items: [i('Nastavení 12 / 24 hodin platí všude: ve výkazech, přehledu, protokolu aktivit, oznámeních i exportech.')],
    },
    '1.6.1': {
        title: 'Celá aplikace česky',
        summary: 'Mezi angličtinou a češtinou přepnete v Nastavení.',
        items: [n('Celá aplikace je přeložená do češtiny.')],
    },
    '1.6.0': {
        title: 'Nastavení a oznámení',
        summary: 'Přizpůsobte si aplikaci a sledujte změny ve zvonečku.',
        items: [
            n('Nastavení: jazyk, světlý nebo tmavý motiv, formát 12 / 24 hodin, výchozí místo pro příchod a barevná schémata.'),
            n('Oznámení v aplikaci (zvoneček): změny směn a rozhodnutí o změně jména.'),
            n('Profil člověka se otevře z nástěnky, výkazů i protokolu aktivit.'),
            i('Protokol aktivit zaznamenává i změny uživatelského jména a jména.'),
        ],
    },
    '1.5.0': {
        title: 'Stvořeno pro telefony',
        summary: 'Spodní lišta, větší tlačítka a dialogy, které se vejdou na obrazovku.',
        items: [
            n('Spodní lišta s kartami na telefonu.'),
            i('Větší tlačítka a dotykové plochy.'),
            i('Dialogy se otevírají jako panely zdola a drží se nad klávesnicí.'),
            f('Nic se neschovává pod výřez displeje ani lištu prohlížeče.'),
        ],
    },
    '1.4.0': {
        title: 'Pozvánky',
        summary: 'Pozvěte tým e-mailem.',
        items: [
            n('Pozvánky e-mailem: v pozvánce je jméno, organizace a role.'),
            n('Změna uživatelského jména a jména v Nastavení.'),
            n('Moje směny: historie směn se statistikami a grafy.'),
            i('Přihlášení uživatelským jménem je bezpečnější.'),
        ],
    },
    '1.3.2': {
        title: 'Správa',
        summary: 'Zaměstnanci a místa na jednom místě.',
        items: [
            n('Správa zaměstnanců, míst a organizace.'),
            f('Barvy karet směn po změně místa.'),
        ],
    },
    '1.3.0': {
        title: 'Přepracovaná změna místa',
        summary: 'Změna místa během směny funguje spolehlivěji.',
        items: [i('Změna místa během směny funguje spolehlivěji a aplikace je rychlejší a bezpečnější.')],
    },
    '1.2.3': {
        title: 'Přehled vašich směn',
        summary: 'Vaše směny a hodiny na jedné stránce.',
        items: [n('Stránka Přehled: vaše směny s výběrem data a živou délkou aktuální směny.')],
    },
    '1.2.2': {
        title: 'Nový vzhled pro telefony',
        summary: 'Navrženo nejdřív pro telefony.',
        items: [
            i('Celá aplikace je přepracovaná nejdřív pro telefony.'),
            f('Odsazení na iPhonu a avatary v tmavém režimu.'),
        ],
    },
    '1.2.1': {
        title: 'Tmavý režim',
        summary: 'Šetrný k očím i v noci.',
        items: [n('Tmavý režim s plynulými přechody.')],
    },
    '1.1.0': {
        title: 'Nová nástěnka',
        summary: 'Přepracovaná nástěnka a karty směn.',
        items: [
            i('Přepracovaná nástěnka a karty směn.'),
            i('Tlačítka míst, která dobře fungují na telefonu.'),
        ],
    },
    '1.0.2': {
        title: 'Organizace a živé směny',
        summary: 'Každá firma vidí jen svůj tým a směny se aktualizují živě.',
        items: [
            n('Organizace: každá firma vidí jen své lidi a směny.'),
            n('Přihlášení uživatelským jménem a odhlášení.'),
            n('Karty směn se aktualizují živě, bez obnovení stránky.'),
            f('Jména a data se zobrazují správně.'),
        ],
    },
    '1.0.0': {
        title: 'První verze',
        summary: 'Příchod na místě a přehled, kdo pracuje.',
        items: [
            n('Vyberte místo, začněte a ukončete směnu.'),
            n('Nástěnka, kdo pracuje na kterém místě.'),
            n('Funguje v prohlížeči na telefonu i počítači.'),
        ],
    },
};
