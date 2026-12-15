import { f, i, n, type UpdateTexts } from './types';

/** Novinky — slovenčina. Rovnaké verzie a poradie položiek ako ostatné jazyky. */
export const POSTS: UpdateTexts = {
    '1.16.1': {
        title: 'Vylepšený kiosk a opravy pre iPhone',
        summary: 'Jednoduchšie spustenie kiosku a pripomienka PINu pre každého, kto sa zapisuje na tablete.',
        items: [
            n('Na prihlasovacej obrazovke je odkaz „Použiť tablet ako kiosk“. S ďalšou aktualizáciou aplikácie pôjde v Androide aj na iPhone naskenovať párovací QR kód.'),
            n('Kto je na tablete v zozname a ešte nemá PIN, uvidí na obrazovke Domov pripomienku, aby si ho nastavil.'),
            i('PIN pre kiosk je teraz v Nastaveniach → Kiosk (predtým bol v profile).'),
            i('Kiosk má tlačidlo na obnovenie a zoznam ľudí sa načítava každú minútu, takže práve nastavený PIN funguje hneď.'),
            i('Odchod sa dá zapísať minútu po príchode (predtým po dvoch) a kiosk vysvetlí, prečo to ešte nejde.'),
            f('Otváracie hodiny na iPhone: polia „Otvára“ a „Zatvára“ sa už neprekrývajú a prázdne pole ukazuje --:--.'),
        ],
    },
    '1.16.0': {
        title: 'Zákonník práce v rozpise zmien',
        summary: 'Rozpis upozorní na limity zákonníka práce, ale uloženie ani zverejnenie nikdy nezablokuje.',
        items: [
            n('Typ pracovného pomeru: HPP, DPP alebo DPČ pri každom človeku.'),
            n('Upozornenia v rozpise: zmena dlhšia ako 12 hodín, DPP nad 300 hodín ročne, DPČ v priemere nad 20 hodín týždenne, limity nadčasov a potvrdenie, keď zverejňujete zmeny s krátkym predstihom.'),
            n('Prehľad prečítania: kto a kedy otvoril zverejnený rozpis, s pripomienkami a exportom do CSV.'),
            n('Dovolenka na DPP a DPČ, počítaná tak, ako ju určuje zákon.'),
            n('Príchod len na Wi-Fi podniku: dá sa zapnúť pri každom mieste, s výnimkami napríklad pre kuriérov. Odchod odinakiaľ naďalej funguje a vo Výkazoch je označený.'),
            n('Kiosk na zdieľanom tablete pri vchode: každý zapisuje príchod a odchod vlastným PINom a tablet môže ukazovať, kto je dnes v práci.'),
            i('Podklady na mzdy teraz obsahujú typ pracovného pomeru, nadčasy a hodiny na DPP a DPČ od 1. januára.'),
            i('Nové tarify: Team rastie plynulo s veľkosťou tímu a Free teraz zahŕňa push notifikácie a prehľad odpracovaných hodín (len na čítanie).'),
            f('Stránka Tím sa opäť vždy načíta a na malých telefónoch sa už text neorezáva.'),
        ],
    },
    '1.15.9': {
        title: 'Ukážka priamo v aplikácii',
        summary: 'Ukážka sa otvorí rovno v aplikácii pre Android a iPhone.',
        items: [
            i('Ukážka sa otvorí vnútri aplikácie, nie vo vonkajšom prehliadači.'),
            i('Texty v ukážke sú vo vašom jazyku.'),
            f('Lišta ukážky sa zmestí aj na úzke telefóny.'),
        ],
    },
    '1.15.8': {
        title: 'Menej chýb pri registrácii',
        summary: 'Registrácia spozná preklep v e-maile.',
        items: [
            n('Registrácia navrhne opravu preklepu v doméne e-mailu („Nemysleli ste …@gmail.com?“).'),
            i('Registrácia, ktorú nikto do 7 dní nepotvrdí, sa zmaže aj s prázdnou organizáciou.'),
            f('Vymyslené adresy ukážkových ľudí sa už nezobrazujú v zozname Tím ani v profiloch.'),
        ],
    },
    '1.15.7': {
        title: 'Ukážka z prihlasovacej obrazovky',
        summary: 'Pozrite si Shiftellu bez účtu.',
        items: [n('Na prihlasovacej obrazovke je odkaz „Otvoriť ukážku“.')],
    },
    '1.15.4': {
        title: 'Bezpečnejšie pozvánky a prihlásenie',
        summary: 'Zabezpečenie, o ktoré sa nemusíte starať.',
        items: [
            i('Odkazy v pozvánkach vedú len na stránku Shiftelly a počet pozvánok v krátkom čase je obmedzený.'),
            i('Prihlásenie používateľským menom je lepšie chránené proti hádaniu.'),
        ],
    },
    '1.15.2': {
        title: 'Filter podľa roly a tlačidlo obnoviť',
        summary: 'Rýchlejšie nájdete správnych ľudí a obrazovku obnovíte jedným ťuknutím.',
        items: [
            n('Filter podľa roly v Tíme, Rozpise a Výkazoch, vrátane ľudí bez roly.'),
            n('Tlačidlo obnoviť v hlavičke na telefóne a v bočnom paneli znova načíta všetko na obrazovke.'),
            f('Rozbaľovacie ponuky zostávajú na obrazovke: pri spodnom okraji sa otvoria nahor a v dialógoch sa posúvajú.'),
        ],
    },
    '1.15.1': {
        title: 'Lepšie na telefóne',
        summary: 'Karty namiesto širokých tabuliek a sprievodca pre nové organizácie.',
        items: [
            i('Telefóny: karty namiesto širokých tabuliek, nič neuteká do strany a výber mesiaca sa zmestí.'),
            i('Nová organizácia bez miesta dostane návod, ako pridať prvé, a zamestnanci vidia, prečo sa zatiaľ nemôžu zapísať.'),
            i('Údaje o firme (IČO) sú na jednom mieste.'),
            n('Anonymné počítanie otvorení aplikácie, bez osobných údajov — opísané v zásadách ochrany osobných údajov.'),
        ],
    },
    '1.15.0': {
        title: 'Pripravené na platené tarify',
        summary: 'Platby sú pripravené na koniec bezplatnej bety. Počas bety sa nič neplatí.',
        items: [
            n('Pred zmenou tarifu uvidíte presnú sumu, ktorú karta dnes zaplatí.'),
            n('Platobné stránky a faktúry sú vo vašom jazyku.'),
            n('E-maily o skúšobnom období a o neúspešnej platbe.'),
            n('Obchodné podmienky platenej služby a zmluva o spracúvaní osobných údajov na webe.'),
            i('Zmazanie posledného účtu zruší predplatné, takže prázdna organizácia nikdy neplatí.'),
        ],
    },
    '1.14.11': {
        title: 'Stránka o zmazaní účtu',
        summary: 'Ako zmazať účet, vysvetlené na jednej stránke.',
        items: [
            n('Stránka shiftella.app/delete-account vysvetľuje, ako zmazať účet v aplikácii alebo e-mailom.'),
            i('Aplikácia pre Android je pripravená pre Google Play.'),
            f('Telefóny: popis „potiahnite na ukončenie zmeny“ sa už neschováva pod tlačidlo.'),
        ],
    },
    '1.14.10': {
        title: 'Prehľadnejšia obrazovka Domov na telefóne',
        summary: 'Drobné opravy na obrazovke Domov.',
        items: [
            f('Karty poznámky k zmene a odovzdávky majú na telefóne celé nadpisy.'),
            i('Pozdrav vypisuje mesiac slovom.'),
        ],
    },
    '1.14.9': {
        title: 'Ukážka, ktorá naozaj funguje',
        summary: 'Akcie v ukážke sa teraz prejavia.',
        items: [f('V ukážke sa schválenie výmeny alebo žiadosti, zverejnenie rozpisu aj úpravy výkazov naozaj prejavia.')],
    },
    '1.14.8': {
        title: 'Plynulejšie na telefóne a tablete',
        summary: 'Nič nepreteká z kariet a pohyb je pokojnejší.',
        items: [
            f('Telefóny a tablety: nič už nepreteká z kariet a tlačidlá s ikonami sú na malých obrazovkách kompaktné.'),
            i('Plynulejší pohyb: panely vychádzajú zdola, zatváranie sa rozplynie a systémové nastavenie „obmedziť pohyb“ platí všade.'),
        ],
    },
    '1.14.7': {
        title: 'Opravy ukážky a súkromia',
        summary: 'Ukážka funguje každý deň a písma sú z nášho servera.',
        items: [
            f('Ukážka funguje každý deň v mesiaci (na konci mesiaca bola prázdna).'),
            i('Písma sa načítavajú zo shiftella.app, bez požiadaviek na Google Fonts.'),
        ],
    },
    '1.14.6': {
        title: 'Opravený odkaz na ukážku',
        summary: 'Rýchla oprava odkazu na ukážku.',
        items: [f('„Pozrieť ukážku“ opäť otvorí ukážku, nie úvodnú stránku.')],
    },
    '1.14.5': {
        title: 'Vyskúšajte Shiftellu v prehliadači',
        summary: 'Celá aplikácia na vzorovej kaviarni, nič sa neukladá.',
        items: [
            n('Ukážka na shiftella.app/demo: celá aplikácia na ukážkovej kaviarni, nič sa neukladá a po zatvorení karty zmizne.'),
            i('Prepínač jazykov ukazuje CZ / EN / SK / UA.'),
            i('Kontrolný zoznam na začiatok sa dá skryť na chvíľu alebo natrvalo.'),
        ],
    },
    '1.14.4': {
        title: 'Nový náhľad odkazu',
        summary: 'Nový obrázok, keď zdieľate shiftella.app.',
        items: [i('Nový náhľadový obrázok pri zdieľaní odkazu na shiftella.app a čerstvá snímka aplikácie na webe.')],
    },
    '1.14.3': {
        title: 'Nové zásady ochrany osobných údajov',
        summary: 'Zrozumiteľnejšie zásady v štyroch jazykoch.',
        items: [n('Nové zásady ochrany osobných údajov v češtine, angličtine, slovenčine a ukrajinčine: kto spracúva aké údaje, ako dlho a aké máte práva.')],
    },
    '1.14.2': {
        title: 'Bezpečnostná aktualizácia',
        summary: 'Férovejší zápis dochádzky a lepšie chránené účty.',
        items: [
            i('Príchod a odchod sa zapisujú podľa času servera, takže začiatok zmeny sa nedá dodatočne posunúť.'),
            i('Po priveľkom počte nesprávnych hesiel sa prihlásenie na 15 minút pozastaví.'),
            i('Heslo musí mať aspoň 8 znakov.'),
            i('Podpora je všade na adrese support@shiftella.app.'),
        ],
    },
    '1.14.1': {
        title: 'Opravy pre iPad',
        summary: 'Drobné opravy rozloženia na tabletoch.',
        items: [
            f('Tablety: aplikácia už nezasahuje pod stavový riadok iPadu.'),
            f('Riadky v bočnom paneli majú všade rovnaké rozostupy.'),
        ],
    },
    '1.14.0': {
        title: 'Voľno, poznámky k zmenám a mzdy',
        summary: 'Dovolenka v hodinách, odovzdávka medzi zmenami, podklady na mzdy a dva nové jazyky.',
        items: [
            n('Voľno: viac druhov neprítomnosti, zostatok dovolenky v hodinách, žiadosti na časť dňa a náhradné voľno za prácu vo sviatok.'),
            n('Poznámky k zmene a odovzdávka: ďalší človek na mieste vašu poznámku uvidí a označí ako prečítanú.'),
            n('Náklady rozpisu: mzdy a nadčasy vidíte v rozpise ešte pred zverejnením.'),
            n('Podklady na mzdy do Excelu, CSV alebo Money S3.'),
            n('Prehľady pre majiteľov: hodiny oproti plánu, mzdové náklady, neprítomnosť a neskoré príchody.'),
            n('Dokumenty zamestnancov (zmluvy, zdravotné preukazy, školenia) s upozornením na koniec platnosti.'),
            n('Pripomienky zmien, ranný súhrn a oznamy pre vybrané miesta alebo roly, s potvrdením prečítania.'),
            n('Ukážkové údaje: vyskúšajte Shiftellu na zaplnenej kaviarni a jedným ťuknutím ich zase zmažte.'),
            n('Pomocník a „Poslať spätnú väzbu“ priamo v aplikácii.'),
            n('Slovenčina a ukrajinčina v aplikácii aj na webe.'),
        ],
    },
    '1.13.0': {
        title: 'Telegram, kalendár a import',
        summary: 'Zmeny v Telegrame aj vo vašom kalendári a celý tím naimportovaný z Excelu.',
        items: [
            n('Telegram bot @shiftella_bot: vaše zmeny, dnešok, hodiny a oznamy, vedúci môžu schvaľovať žiadosti. Posiela aj kópiu každej notifikácie.'),
            n('Odber kalendára: zverejnené zmeny a schválené voľno v kalendári Google, Apple alebo Outlook.'),
            n('Import ľudí z Excelu alebo CSV, s náhľadom ešte pred odoslaním pozvánok.'),
            n('Nový web shiftella.app s prehľadom funkcií, taríf a odpoveďami na časté otázky.'),
        ],
    },
    '1.12.0': {
        title: 'Ahoj, Shiftella',
        summary: 'Z Planuj Směny je Shiftella, na adrese shiftella.app.',
        items: [
            n('Nové meno, logo aj adresa: shiftella.app.'),
            n('Tarify Free, Team a Business. Každá nová organizácia si môže Business vyskúšať zadarmo.'),
            i('Prihlásenie: obnovenie zabudnutého hesla, jasný krok „potvrďte e-mail“, kontrola polí pri písaní a upozornenie na Caps Lock.'),
            i('Nový domov na vlastnom serveri v Nemecku (EÚ).'),
        ],
    },
    '1.11.0': {
        title: 'Vlastné roly a výmeny zmien',
        summary: 'Majitelia sa môžu registrovať, roly si určíte sami a každá akcia je zaznamenaná.',
        items: [
            n('Registrácia majiteľa: založte si účet a organizáciu a stanete sa jej hlavným adminom.'),
            n('Vlastné roly s ľubovoľným názvom a farbou a oprávneniami podľa oblastí (rozpis, výkazy, žiadosti, oznamy, tím, mzdy, miesta…).'),
            n('Výmeny zmien: ponúknete zmenu, kolega ju vezme a vedúci výmenu schváli.'),
            n('Nové žiadosti: o rolu, o čokoľvek iné, alebo sťažnosť — pokojne anonymne.'),
            n('Štyri oči: nikto neschvaľuje vlastnú žiadosť.'),
            n('Pravidlá odpočinku podľa zákonníka práce: upozornenie na menej ako 11 hodín medzi zmenami a viac ako 6 dní za sebou.'),
            i('Protokol aktivít zaznamená každú akciu: príchody, rozpis, žiadosti, výmeny, oznamy, roly a ďalšie.'),
            i('Otváracie hodiny miesta sa ukazujú v mriežke rozpisu a zmeny mimo nich sú označené.'),
            f('Moje hodiny sa už neposúvajú do prázdna a stránky sa otvárajú hore.'),
        ],
    },
    '1.10.0': {
        title: 'Nový vzhľad a jasné roly',
        summary: 'Svieži dizajn celej aplikácie a nástroje na plánovanie rozpisu.',
        items: [
            n('Nový kompaktný „sklenený“ dizajn na všetkých stránkach, s ladeným tmavým režimom.'),
            n('Roly: admini plánujú a rozhodujú, vedúci vidia rozpis, výkazy a žiadosti tímu, ale nič nemenia.'),
            n('Žiadosti na jednom mieste: schváliť, alebo zamietnuť s dôvodom, ktorý človek uvidí; vlastnú čakajúcu žiadosť môžete stiahnuť.'),
            n('Potvrdzovanie zmien, dostupnosť (dni, keď nemôžete), cieľové obsadenie a voľné zmeny na prevzatie.'),
            n('Šablóny zmien a štetec na maľovanie zmien v mriežke.'),
            n('Upozornenie, keď plánujete niekoho na štátny sviatok.'),
            n('Oznamy: zverejniť, pripnúť, upraviť, s push notifikáciou a odznakom neprečítaných.'),
            n('Nastavenia miesta: otváracie hodiny a prestávka.'),
            i('Moje hodiny: plán na mesiac a graf hodín v priebehu mesiaca, v porovnaní s minulým mesiacom.'),
            i('Spodná lišta na telefóne sa riadi vašou rolou.'),
            f('Dialógy už nezostávajú pod rozmazanými panelmi a „Začať zmenu“ bez miesta opäť ukáže nápovedu.'),
        ],
    },
    '1.9.0': {
        title: 'Rozpis zmien',
        summary: 'Naplánujte zmeny na celý mesiac a zverejnite ich, keď budú hotové.',
        items: [
            n('Mriežka rozpisu (ľudia × dni, ako papierový rozpis) a mesačný kalendár pre každé miesto.'),
            n('Koncept a zverejnenie: ľudia vidia len zverejnené zmeny.'),
            n('Kopírovať minulý mesiac, rýchle vyplnenie krátkeho a dlhého týždňa, písmená miest a súčet hodín pri každom.'),
            n('Voľno: dovolenka, choroba a iná neprítomnosť, so žiadosťami a schvaľovaním.'),
            n('Notifikácie o zverejnení a úprave zmien a upozornenie, keď niekto nepríde na zmenu.'),
            n('Exporty, ktoré vyzerajú ako obrazovka, a karta „ďalšia zmena“ na obrazovke Domov.'),
            n('Voliteľný zámok aplikácie cez Face ID alebo odtlačok prsta, zbaliteľný bočný panel a upozornenie na výpadok pripojenia.'),
        ],
    },
    '1.8.0': {
        title: 'Push notifikácie',
        summary: 'Notifikácie v telefóne a pohodlnejší začiatok a koniec zmeny.',
        items: [
            n('Push notifikácie o úpravách zmien, účtu a žiadostiach, s vypínačom pre každý druh v Nastaveniach.'),
            n('Živý časovač „na zmene“ a ukončenie zmeny potiahnutím na telefóne.'),
            i('Nový vzhľad žiadostí a tlačidlo Späť po rozhodnutí.'),
            i('Tlačidlá a texty majú lepší kontrast vo všetkých farebných schémach.'),
            f('Keď vedúci upraví minulú zmenu, vaša aktuálna zmena už neskončí.'),
            f('Zmeny sa radia podľa vášho miestneho mesiaca.'),
        ],
    },
    '1.7.5': {
        title: 'Ako natívna aplikácia',
        summary: 'Tlačidlo späť, obnovenie potiahnutím a vibrácie na telefóne.',
        items: [
            n('Potiahnutím nadol na obrazovke Domov ju obnovíte.'),
            n('Jemné vibrácie pri začiatku a konci zmeny a výbere miesta.'),
            i('Tlačidlo späť na telefóne najprv zatvorí otvorený panel alebo dialóg.'),
            i('Tabuľky sa pri načítavaní ukazujú v pokojnom zástupnom tvare namiesto kolieska.'),
        ],
    },
    '1.7.4': {
        title: 'Nová ponuka Viac',
        summary: 'Všetko na telefóne v jednej prehľadnej ponuke.',
        items: [
            n('Ponuka Viac na telefóne je rozdelená do sekcií, s rýchlymi prepínačmi motívu a jazyka.'),
            f('Uloženie mena alebo používateľského mena na telefóne už aplikáciu znova nenačíta.'),
            f('Exporty na telefóne otvoria ponuku zdieľania, pre PDF, CSV aj Excel.'),
            f('Verzia aplikácie v Nastaveniach je správna.'),
        ],
    },
    '1.7.3': {
        title: 'Hľadanie všetkého',
        summary: 'Na ľubovoľnú stránku alebo miesto za sekundu.',
        items: [n('Hľadanie cez ⌘K / Ctrl K alebo ikonu lupy na telefóne: skok na ľubovoľnú stránku alebo miesto.')],
    },
    '1.7.2': {
        title: 'Vyladenie aplikácie v telefóne',
        summary: 'Drobnosti, vďaka ktorým je aplikácia v telefóne ako doma.',
        items: [
            n('Svetlá a tmavá úvodná obrazovka.'),
            i('Tlačidlo späť v Androide a klávesnica sa správajú tak, ako čakáte.'),
            i('Exporty sa dajú zdieľať priamo z telefónu.'),
            f('Pole hľadania v správe používa bežnú veľkosť písma.'),
        ],
    },
    '1.7.0': {
        title: 'Nová navigácia a výber miesta',
        summary: 'Úhľadnejší bočný panel a rýchlejší výber miesta.',
        items: [
            n('Bočný panel je rozdelený na Práca, Správa a Systém.'),
            n('Nový výber miesta s poslednými miestami hore a hľadaním, na počítači ako vyskakovacie okno, na telefóne ako panel.'),
            i('Domov ukazuje len miesta, kde práve niekto pracuje.'),
        ],
    },
    '1.6.6': {
        title: 'Bočný panel s vaším miestom',
        summary: 'Aktuálne miesto a zoznam miest priamo v bočnom paneli.',
        items: [
            n('Bočný panel ukazuje, kde ste na zmene, a dá sa z neho zapísať príchod alebo prepnúť miesto.'),
            i('Kompaktnejší bočný panel.'),
        ],
    },
    '1.6.5': {
        title: 'Rýchlejšie načítavanie',
        summary: 'Aplikácia sa spúšťa rýchlejšie.',
        items: [i('Aplikácia sa načítava rýchlejšie a aktualizácie sťahujú menej dát.')],
    },
    '1.6.4': {
        title: 'Dátumy vo vašom jazyku',
        summary: 'Názvy mesiacov a dní podľa jazyka aplikácie.',
        items: [
            i('Názvy mesiacov a dní v týždni sa všade riadia jazykom aplikácie, aj v exportoch.'),
            i('Hodiny v hlavičke rešpektujú nastavenie 12 / 24 hodín.'),
        ],
    },
    '1.6.3': {
        title: 'Opravy bočného panela',
        summary: 'Drobné opravy v bočnom paneli.',
        items: [
            f('Prepnutie jazyka už nezdvojí položku v bočnom paneli.'),
            f('Dlhý zoznam miest sa správne posúva.'),
        ],
    },
    '1.6.2': {
        title: 'Formát 12 / 24 hodín všade',
        summary: 'Váš formát času platí v celej aplikácii.',
        items: [i('Nastavenie 12 / 24 hodín platí všade: vo výkazoch, prehľade, protokole aktivít, notifikáciách aj exportoch.')],
    },
    '1.6.1': {
        title: 'Celá aplikácia po česky',
        summary: 'Medzi angličtinou a češtinou prepnete v Nastaveniach.',
        items: [n('Celá aplikácia je preložená do češtiny.')],
    },
    '1.6.0': {
        title: 'Nastavenia a notifikácie',
        summary: 'Prispôsobte si aplikáciu a sledujte novinky vo zvončeku.',
        items: [
            n('Nastavenia: jazyk, svetlý alebo tmavý motív, formát 12 / 24 hodín, predvolené miesto pre príchod a farebné schémy.'),
            n('Notifikácie v aplikácii (zvonček): úpravy zmien a rozhodnutia o zmene mena.'),
            n('Profil človeka sa otvorí z nástenky, výkazov aj protokolu aktivít.'),
            i('Protokol aktivít zaznamenáva aj zmeny používateľského mena a mena.'),
        ],
    },
    '1.5.0': {
        title: 'Stvorené pre telefóny',
        summary: 'Spodná lišta, väčšie tlačidlá a dialógy, ktoré sa zmestia na obrazovku.',
        items: [
            n('Spodná lišta s kartami na telefóne.'),
            i('Väčšie tlačidlá a dotykové plochy.'),
            i('Dialógy sa otvárajú ako panely zdola a držia sa nad klávesnicou.'),
            f('Nič sa neschováva pod výrez displeja ani lištu prehliadača.'),
        ],
    },
    '1.4.0': {
        title: 'Pozvánky',
        summary: 'Pozvite tím e-mailom.',
        items: [
            n('Pozvánky e-mailom: v pozvánke je meno, organizácia a rola.'),
            n('Zmena používateľského mena a mena v Nastaveniach.'),
            n('Moje zmeny: história zmien so štatistikami a grafmi.'),
            i('Prihlásenie používateľským menom je bezpečnejšie.'),
        ],
    },
    '1.3.2': {
        title: 'Správa',
        summary: 'Zamestnanci a miesta na jednom mieste.',
        items: [
            n('Správa zamestnancov, miest a organizácie.'),
            f('Farby kariet zmien po prepnutí miesta.'),
        ],
    },
    '1.3.0': {
        title: 'Prepracované prepínanie miesta',
        summary: 'Prepnutie miesta počas zmeny funguje spoľahlivejšie.',
        items: [i('Prepnutie miesta počas zmeny funguje spoľahlivejšie a aplikácia je rýchlejšia a bezpečnejšia.')],
    },
    '1.2.3': {
        title: 'Prehľad vašich zmien',
        summary: 'Vaše zmeny a hodiny na jednej stránke.',
        items: [n('Stránka Prehľad: vaše zmeny s výberom dátumu a živou dĺžkou aktuálnej zmeny.')],
    },
    '1.2.2': {
        title: 'Nový vzhľad pre telefóny',
        summary: 'Navrhnuté najprv pre telefóny.',
        items: [
            i('Celá aplikácia je prepracovaná najprv pre telefóny.'),
            f('Odsadenie na iPhone a avatary v tmavom režime.'),
        ],
    },
    '1.2.1': {
        title: 'Tmavý režim',
        summary: 'Šetrný k očiam aj v noci.',
        items: [n('Tmavý režim s plynulými prechodmi.')],
    },
    '1.1.0': {
        title: 'Nová nástenka',
        summary: 'Prepracovaná nástenka a karty zmien.',
        items: [
            i('Prepracovaná nástenka a karty zmien.'),
            i('Tlačidlá miest, ktoré dobre fungujú na telefóne.'),
        ],
    },
    '1.0.2': {
        title: 'Organizácie a živé zmeny',
        summary: 'Každá firma vidí len svoj tím a zmeny sa aktualizujú naživo.',
        items: [
            n('Organizácie: každá firma vidí len svojich ľudí a zmeny.'),
            n('Prihlásenie používateľským menom a odhlásenie.'),
            n('Karty zmien sa aktualizujú naživo, bez obnovenia stránky.'),
            f('Mená a dátumy sa zobrazujú správne.'),
        ],
    },
    '1.0.0': {
        title: 'Prvá verzia',
        summary: 'Príchod na mieste a prehľad, kto pracuje.',
        items: [
            n('Vyberte miesto, začnite a ukončite zmenu.'),
            n('Nástenka, kto pracuje na ktorom mieste.'),
            n('Funguje v prehliadači na telefóne aj počítači.'),
        ],
    },
};
