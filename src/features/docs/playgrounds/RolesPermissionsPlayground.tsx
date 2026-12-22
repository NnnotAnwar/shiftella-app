import { useState } from 'react';
import { CaretDownIcon, CaretUpIcon, CheckIcon, LockSimpleIcon, PlusIcon, TrashIcon, UsersThreeIcon, XIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import type { PermissionAction, PermissionArea, PermissionMap, User } from '@shared/types';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { can, outranks, type Capability } from '@shared/auth/permissions';
import { ACTIONS, AREAS, ROLE_COLORS, emptyGrants, peopleKey, toggleGrant, type Grants } from '@features/roles/types';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';

/**
 * --- PLAYGROUND: roles and permissions (article roles-permissions) ---
 * Team → Roles with a sample café: the role list (top = most powerful), the
 * permission matrix of the picked role and, below, what a person in that role
 * can and can't do in plain words. Driven by the app's own model:
 *   • can() / outranks() from permissions.ts decide every "can" and "manages";
 *   • toggleGrant() keeps the matrix valid (change needs view, delete needs change);
 *   • the presets mirror _seed_org_roles (migration 20261107100800);
 *   • effective permissions = own role ∪ the default role (profile_has_permission);
 *   • a new role takes the lowest free slot (org_roles_position trigger), moving
 *     swaps with the neighbour (move_org_role), deleting moves its people to the
 *     default role (org_roles_before_delete) — all mirrored here, nothing saved.
 */

type Preset = 'head_admin' | 'admin' | 'manager' | 'supervisor' | 'employee';
type Level = 'Head Admin' | 'Admin' | 'Manager' | 'Supervisor' | 'Employee';
const PRESET_LEVEL: Record<Preset, Level> = { head_admin: 'Head Admin', admin: 'Admin', manager: 'Manager', supervisor: 'Supervisor', employee: 'Employee' };

/** Mirror of public.level_for_position(): the level follows the position. */
const levelFor = (sort: number): Level => (sort >= 40 ? 'Head Admin' : sort >= 30 ? 'Admin' : sort >= 20 ? 'Manager' : sort >= 10 ? 'Supervisor' : 'Employee');

interface PRole {
    id: string;
    preset: Preset | null;
    /** Custom roles only; null = the sample "Shift lead" (named per language). */
    name: string | null;
    color: string;
    sort: number;
    grants: Grants;
}

const FULL = { read: true, write: true, delete: true };
const READ = { read: true, write: false, delete: false };
const grantsWith = (rows: Partial<Grants>): Grants => ({ ...emptyGrants(), ...rows });
const allGrants = (): Grants => Object.fromEntries(AREAS.map((a) => [a, { ...FULL }])) as Grants;

// The presets as _seed_org_roles creates them, plus one custom role.
const INITIAL: PRole[] = [
    { id: 'head', preset: 'head_admin', name: null, color: '#f59e0b', sort: 40, grants: allGrants() },
    {
        id: 'admin',
        preset: 'admin',
        name: null,
        color: '#ef4444',
        sort: 30,
        grants: grantsWith({ rota: FULL, timesheets: FULL, requests: FULL, announcements: FULL, members: FULL, wages: FULL, locations: READ, activity: READ }),
    },
    { id: 'manager', preset: 'manager', name: null, color: '#eab308', sort: 20, grants: grantsWith({ rota: READ, timesheets: READ, requests: READ, members: READ, announcements: READ }) },
    { id: 'lead', preset: null, name: null, color: '#8b5cf6', sort: 15, grants: grantsWith({ rota: { read: true, write: true, delete: false }, timesheets: READ }) },
    { id: 'supervisor', preset: 'supervisor', name: null, color: '#3b82f6', sort: 10, grants: emptyGrants() },
    { id: 'employee', preset: 'employee', name: null, color: '#22c55e', sort: 0, grants: emptyGrants() },
];

const PEOPLE: { id: string; name: string; role: string }[] = [
    { id: 'eva', name: 'Eva Dvořáková', role: 'head' },
    { id: 'tomas', name: 'Tomáš Král', role: 'admin' },
    { id: 'klara', name: 'Klára Horáková', role: 'manager' },
    { id: 'jakub', name: 'Jakub Marek', role: 'lead' },
    { id: 'petra', name: 'Petra Nováková', role: 'supervisor' },
    { id: 'lukas', name: 'Lukáš Svoboda', role: 'employee' },
    { id: 'anna', name: 'Anna Veselá', role: 'employee' },
];

const CAPS: Exclude<Capability, 'team.view'>[] = [
    'rota.view',
    'rota.edit',
    'rota.delete',
    'timesheets.view',
    'timesheets.edit',
    'timesheets.delete',
    'requests.view',
    'requests.decide',
    'requests.delete',
    'announcements.post',
    'members.view',
    'members.manage',
    'members.delete',
    'wages.edit',
    'locations.manage',
    'activity.view',
    'roles.view',
    'roles.manage',
    'roles.delete',
    'analytics.view',
];
type Cap = (typeof CAPS)[number];

type Editor = 'head' | 'admin';

interface Copy {
    editingAs: string;
    shiftLead: string;
    what: string;
    can: string;
    cant: string;
    own: string;
    holders: string;
    below: string;
    nobodyBelow: string;
    belowPower: string;
    belowNoPower: string;
    pw: { members: string; wages: string; timesheets: string };
    caps: Record<Cap, string>;
    noRolesNote: string;
    asHead: { title: string; why: string };
    asAdmin: { title: string; why: string };
    noRoles: { title: string; why: string };
    editable: string;
    granted: string;
    removed: string;
    chainOn: string;
    chainOff: string;
    nowCan: string;
    nowCant: string;
    fromDefault: string;
    affects: string;
    everyone: string;
    blocked: string;
    headTop: string;
    defaultBottom: string;
    atEdge: string;
    onlyBelow: string;
    movedUp: string;
    movedDown: string;
    movedWhy: string;
    created: string;
    createdWhy: string;
    deletedEmpty: string;
    nobody: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        editingAs: 'Kdo role upravuje?',
        shiftLead: 'Vedoucí směny',
        what: 'Co smí {role}',
        can: 'Smí',
        cant: 'Nesmí',
        own: 'Vidět své směny, hodiny a žádosti (vždy, každý)',
        holders: 'Lidé v roli',
        below: 'Pod nimi v hierarchii',
        nobodyBelow: 'Nikdo — tato role nikoho neřídí.',
        belowPower: 'Smějí {what} — ale jen u těchto lidí.',
        belowNoPower: 'Stojí nad nimi, ale bez oprávnění Změnit u Týmu, Mezd nebo Výkazů u nich nic měnit nemohou.',
        pw: { members: 'upravovat jejich profil', wages: 'nastavovat mzdu', timesheets: 'opravovat výkazy' },
        caps: {
            'rota.view': 'Vidět rozpis celého týmu',
            'rota.edit': 'Plánovat a zveřejňovat rozpis, šablony, volné směny',
            'rota.delete': 'Mazat z rozpisu (např. vypsané volné směny)',
            'timesheets.view': 'Vidět výkazy týmu',
            'timesheets.edit': 'Opravovat výkazy lidí pod sebou',
            'timesheets.delete': 'Mazat záznamy ve výkazech (např. poznámky ke směně)',
            'requests.view': 'Vidět žádosti týmu',
            'requests.decide': 'Schvalovat volno, výměny a změny jména',
            'requests.delete': 'Mazat cizí nebo vyřízené volno',
            'announcements.post': 'Psát, připínat a upravovat oznámení',
            'members.view': 'Otevřít seznam týmu',
            'members.manage': 'Zvát a upravovat lidi pod sebou',
            'members.delete': 'Odebírat lidi pod sebou',
            'wages.edit': 'Nastavovat hodinovou mzdu lidí pod sebou',
            'locations.manage': 'Zakládat a upravovat pobočky',
            'activity.view': 'Číst historii změn',
            'roles.view': 'Otevřít záložku Role',
            'roles.manage': 'Zakládat, posouvat a upravovat role pod svou',
            'roles.delete': 'Mazat role pod svou',
            'analytics.view': 'Vidět přehledy pro majitele (potřebuje rozpis i výkazy)',
        },
        noRolesNote: 'Role {role} teď nemá oprávnění {perm}, takže role upravovat nemůže.',
        asHead: { title: 'Upravuje hlavní admin', why: 'Hlavní admin má vždy všechna oprávnění, takže může zaškrtnout cokoli u každé role pod sebou.' },
        asAdmin: { title: 'Upravuje {name} ({role})', why: 'Měnit jde jen role pod rolí {role} a jen oprávněními, která sám má. Šedá políčka předat nemůže.' },
        noRoles: { title: 'Role {role} nemůže upravovat role', why: 'Role {role} nemá {perm}. Přepněte na hlavního admina, otevřete roli {role} a zaškrtněte to — pak to zkuste znovu.' },
        editable: 'Tuto roli můžete měnit: zaškrtněte, co smí vidět, měnit či mazat.',
        granted: '{perm} zapnuto pro {role}',
        removed: '{perm} vypnuto pro {role}',
        chainOn: 'Změna potřebuje zobrazení a mazání potřebuje změnu, proto se zaškrtla i políčka před ním.',
        chainOff: 'Bez zobrazení není změna a bez změny není mazání, proto se odškrtla i políčka za ním.',
        nowCan: 'Nově smí: {list}.',
        nowCant: 'Už nesmí: {list}.',
        fromDefault: 'Pro ně se nic nemění: totéž už všem dává výchozí role.',
        affects: 'Týká se: {hint}.',
        everyone: 'Je to výchozí role, takže to platí pro všechny členy.',
        blocked: 'Tohle předat nejde',
        headTop: 'Role hlavního admina zůstává vždy nahoře.',
        defaultBottom: 'Výchozí role zůstává vždy dole.',
        atEdge: 'Tím směrem už posunout nejde.',
        onlyBelow: 'Posouvat můžete jen role pod svou.',
        movedUp: '{role} je teď nad rolí {other}',
        movedDown: '{role} je teď pod rolí {other}',
        movedWhy: 'Vyšší role řídí lidi pod sebou. {role} teď řídí: {list}.',
        created: 'Role „{name}“ založena',
        createdWhy: 'Nové role začínají dole, hned nad rolí {default}. Šipkami ji posuňte výš, aby řídila víc lidí.',
        deletedEmpty: 'Tuto roli nikdo neměl.',
        nobody: 'nikoho',
    },
    en: {
        editingAs: 'Who is editing roles?',
        shiftLead: 'Shift lead',
        what: 'What {role} can do',
        can: 'Can',
        cant: 'Can’t',
        own: 'See their own shifts, hours and requests (always, everyone)',
        holders: 'People in this role',
        below: 'Below them in the hierarchy',
        nobodyBelow: 'Nobody — this role manages no one.',
        belowPower: 'They can {what} — but only for these people.',
        belowNoPower: 'They sit above these people, but without Change on Team, Wages or Timesheets they can’t change anything about them.',
        pw: { members: 'edit their profile', wages: 'set their wage', timesheets: 'fix their timesheets' },
        caps: {
            'rota.view': 'See the whole team’s rota',
            'rota.edit': 'Plan and publish the rota, templates, open shifts',
            'rota.delete': 'Delete from the rota (e.g. posted open shifts)',
            'timesheets.view': 'See the team’s timesheets',
            'timesheets.edit': 'Fix the timesheets of people below them',
            'timesheets.delete': 'Delete timesheet entries (e.g. shift notes)',
            'requests.view': 'See the team’s requests',
            'requests.decide': 'Approve time off, swaps and name changes',
            'requests.delete': 'Delete others\' or decided time off',
            'announcements.post': 'Post, pin and edit announcements',
            'members.view': 'Open the team list',
            'members.manage': 'Invite and edit people below them',
            'members.delete': 'Remove people below them',
            'wages.edit': 'Set the hourly wage of people below them',
            'locations.manage': 'Create and edit locations',
            'activity.view': 'Read the activity log',
            'roles.view': 'Open the Roles tab',
            'roles.manage': 'Create, move and edit roles below their own',
            'roles.delete': 'Delete roles below their own',
            'analytics.view': 'See owner analytics (needs rota and timesheets)',
        },
        noRolesNote: '{role} doesn’t have {perm} right now, so they can’t edit roles.',
        asHead: { title: 'The Head Admin is editing', why: 'The Head Admin always holds every permission, so any box can be ticked for every role below the top.' },
        asAdmin: { title: '{name} ({role}) is editing', why: 'Only roles below {role} can be changed, and only with permissions {role} holds. Greyed boxes are the ones they can’t hand out.' },
        noRoles: { title: '{role} can’t edit roles', why: '{role} doesn’t have {perm}. Switch to the Head Admin, open the {role} role and tick it — then try again.' },
        editable: 'You can change this role: tick what it may view, change or delete.',
        granted: '{perm} on for {role}',
        removed: '{perm} off for {role}',
        chainOn: 'Change needs View and Delete needs Change, so the boxes before it were ticked too.',
        chainOff: 'No View means no Change, and no Change means no Delete, so the boxes after it were unticked too.',
        nowCan: 'Now they can: {list}.',
        nowCant: 'Now they can’t: {list}.',
        fromDefault: 'Nothing changes for them: the default role already gives this to everyone.',
        affects: 'Affects: {hint}.',
        everyone: 'This is the default role, so it applies to every member.',
        blocked: 'Can’t hand this out',
        headTop: 'The Head Admin role always stays on top.',
        defaultBottom: 'The default role always stays at the bottom.',
        atEdge: 'It can’t go any further that way.',
        onlyBelow: 'You can only move roles below your own.',
        movedUp: '{role} is now above {other}',
        movedDown: '{role} is now below {other}',
        movedWhy: 'Higher roles manage the people below them. {role} now manages: {list}.',
        created: 'Role “{name}” created',
        createdWhy: 'New roles start at the bottom, just above {default}. Move it up with the arrows so it manages more people.',
        deletedEmpty: 'Nobody had this role.',
        nobody: 'nobody',
    },
    sk: {
        editingAs: 'Kto upravuje roly?',
        shiftLead: 'Vedúci zmeny',
        what: 'Čo smie {role}',
        can: 'Smie',
        cant: 'Nesmie',
        own: 'Vidieť svoje zmeny, hodiny a žiadosti (vždy, každý)',
        holders: 'Ľudia v role',
        below: 'Pod nimi v hierarchii',
        nobodyBelow: 'Nikto — táto rola nikoho neriadi.',
        belowPower: 'Smú {what} — ale len pri týchto ľuďoch.',
        belowNoPower: 'Stoja nad nimi, ale bez oprávnenia Zmeniť pri Tíme, Mzdách alebo Výkazoch u nich nič meniť nemôžu.',
        pw: { members: 'upravovať ich profil', wages: 'nastavovať mzdu', timesheets: 'opravovať výkazy' },
        caps: {
            'rota.view': 'Vidieť rozpis celého tímu',
            'rota.edit': 'Plánovať a zverejňovať rozpis, šablóny, voľné zmeny',
            'rota.delete': 'Mazať z rozpisu (napr. vypísané voľné zmeny)',
            'timesheets.view': 'Vidieť výkazy tímu',
            'timesheets.edit': 'Opravovať výkazy ľudí pod sebou',
            'timesheets.delete': 'Mazať záznamy vo výkazoch (napr. poznámky k zmene)',
            'requests.view': 'Vidieť žiadosti tímu',
            'requests.decide': 'Schvaľovať voľno, výmeny a zmeny mena',
            'requests.delete': 'Mazať cudzie alebo vybavené voľno',
            'announcements.post': 'Písať, pripínať a upravovať oznamy',
            'members.view': 'Otvoriť zoznam tímu',
            'members.manage': 'Pozývať a upravovať ľudí pod sebou',
            'members.delete': 'Odoberať ľudí pod sebou',
            'wages.edit': 'Nastavovať hodinovú mzdu ľudí pod sebou',
            'locations.manage': 'Zakladať a upravovať pobočky',
            'activity.view': 'Čítať históriu zmien',
            'roles.view': 'Otvoriť záložku Roly',
            'roles.manage': 'Zakladať, posúvať a upravovať roly pod svojou',
            'roles.delete': 'Mazať roly pod svojou',
            'analytics.view': 'Vidieť prehľady pre majiteľa (potrebuje rozpis aj výkazy)',
        },
        noRolesNote: 'Rola {role} teraz nemá oprávnenie {perm}, takže roly upravovať nemôže.',
        asHead: { title: 'Upravuje hlavný admin', why: 'Hlavný admin má vždy všetky oprávnenia, takže môže zaškrtnúť čokoľvek pri každej role pod sebou.' },
        asAdmin: { title: 'Upravuje {name} ({role})', why: 'Meniť sa dajú len roly pod rolou {role} a len oprávneniami, ktoré sám má. Sivé políčka odovzdať nemôže.' },
        noRoles: { title: 'Rola {role} nemôže upravovať roly', why: 'Rola {role} nemá {perm}. Prepnite na hlavného admina, otvorte rolu {role} a zaškrtnite to — potom to skúste znova.' },
        editable: 'Túto rolu môžete meniť: zaškrtnite, čo smie vidieť, meniť či mazať.',
        granted: '{perm} zapnuté pre {role}',
        removed: '{perm} vypnuté pre {role}',
        chainOn: 'Zmena potrebuje zobrazenie a mazanie potrebuje zmenu, preto sa zaškrtli aj políčka pred ním.',
        chainOff: 'Bez zobrazenia nie je zmena a bez zmeny nie je mazanie, preto sa odškrtli aj políčka za ním.',
        nowCan: 'Novo smie: {list}.',
        nowCant: 'Už nesmie: {list}.',
        fromDefault: 'Pre nich sa nič nemení: to isté už všetkým dáva predvolená rola.',
        affects: 'Týka sa: {hint}.',
        everyone: 'Je to predvolená rola, takže to platí pre všetkých členov.',
        blocked: 'Toto odovzdať nejde',
        headTop: 'Rola hlavného admina zostáva vždy hore.',
        defaultBottom: 'Predvolená rola zostáva vždy dole.',
        atEdge: 'Tým smerom sa už posunúť nedá.',
        onlyBelow: 'Posúvať môžete len roly pod svojou.',
        movedUp: '{role} je teraz nad rolou {other}',
        movedDown: '{role} je teraz pod rolou {other}',
        movedWhy: 'Vyššie roly riadia ľudí pod sebou. {role} teraz riadi: {list}.',
        created: 'Rola „{name}“ založená',
        createdWhy: 'Nové roly začínajú dole, hneď nad rolou {default}. Šípkami ju posuňte vyššie, aby riadila viac ľudí.',
        deletedEmpty: 'Túto rolu nikto nemal.',
        nobody: 'nikoho',
    },
    uk: {
        editingAs: 'Хто редагує ролі?',
        shiftLead: 'Старший зміни',
        what: 'Що може {role}',
        can: 'Може',
        cant: 'Не може',
        own: 'Бачити свої зміни, години й запити (завжди, кожен)',
        holders: 'Люди в ролі',
        below: 'Нижче в ієрархії',
        nobodyBelow: 'Нікого — ця роль нікому не керує.',
        belowPower: 'Можуть {what} — але лише для цих людей.',
        belowNoPower: 'Вони стоять вище за цих людей, але без дозволу «Змінювати» для Команди, Зарплат чи Табелів нічого в них змінити не можуть.',
        pw: { members: 'редагувати їхній профіль', wages: 'встановлювати ставку', timesheets: 'виправляти табелі' },
        caps: {
            'rota.view': 'Бачити графік усієї команди',
            'rota.edit': 'Планувати й публікувати графік, шаблони, вільні зміни',
            'rota.delete': 'Видаляти з графіка (напр. вільні зміни)',
            'timesheets.view': 'Бачити табелі команди',
            'timesheets.edit': 'Виправляти табелі людей нижче',
            'timesheets.delete': 'Видаляти записи в табелях (напр. нотатки до зміни)',
            'requests.view': 'Бачити запити команди',
            'requests.decide': 'Схвалювати відпустки, обміни та зміни імені',
            'requests.delete': 'Видаляти чужі або вирішені відпустки',
            'announcements.post': 'Писати, закріплювати й редагувати оголошення',
            'members.view': 'Відкривати список команди',
            'members.manage': 'Запрошувати й редагувати людей нижче',
            'members.delete': 'Видаляти людей нижче',
            'wages.edit': 'Встановлювати погодинну ставку людям нижче',
            'locations.manage': 'Створювати й редагувати локації',
            'activity.view': 'Читати журнал змін',
            'roles.view': 'Відкривати вкладку «Ролі»',
            'roles.manage': 'Створювати, переміщувати й редагувати ролі нижче своєї',
            'roles.delete': 'Видаляти ролі нижче своєї',
            'analytics.view': 'Бачити аналітику власника (потрібні графік і табелі)',
        },
        noRolesNote: 'Роль {role} зараз не має дозволу «{perm}», тож редагувати ролі не може.',
        asHead: { title: 'Редагує головний адміністратор', why: 'Головний адміністратор завжди має всі дозволи, тож може позначити будь-що для кожної ролі нижче.' },
        asAdmin: { title: 'Редагує {name} ({role})', why: 'Змінювати можна лише ролі нижче ролі {role} і лише тими дозволами, які вона має. Сірі клітинки передати не можна.' },
        noRoles: { title: 'Роль {role} не може редагувати ролі', why: 'Роль {role} не має дозволу «{perm}». Перемкніться на головного адміністратора, відкрийте роль {role} і позначте його — тоді спробуйте ще раз.' },
        editable: 'Цю роль можна змінити: позначте, що вона може бачити, змінювати чи видаляти.',
        granted: '{perm} увімкнено для ролі {role}',
        removed: '{perm} вимкнено для ролі {role}',
        chainOn: 'Щоб змінювати, треба бачити, а щоб видаляти — змінювати, тому позначилися й клітинки перед нею.',
        chainOff: 'Без перегляду немає змін, а без змін — видалення, тому знялися й клітинки після неї.',
        nowCan: 'Тепер може: {list}.',
        nowCant: 'Тепер не може: {list}.',
        fromDefault: 'Для них нічого не змінюється: те саме всім уже дає роль за замовчуванням.',
        affects: 'Стосується: {hint}.',
        everyone: 'Це роль за замовчуванням, тож вона діє для всіх учасників.',
        blocked: 'Це передати не можна',
        headTop: 'Роль головного адміністратора завжди вгорі.',
        defaultBottom: 'Роль за замовчуванням завжди внизу.',
        atEdge: 'Далі в цей бік уже не можна.',
        onlyBelow: 'Переміщувати можна лише ролі нижче своєї.',
        movedUp: '{role} тепер вище за {other}',
        movedDown: '{role} тепер нижче за {other}',
        movedWhy: 'Вищі ролі керують людьми нижче. {role} тепер керує: {list}.',
        created: 'Роль «{name}» створено',
        createdWhy: 'Нові ролі з’являються внизу, одразу над роллю {default}. Підніміть її стрілками, щоб вона керувала більшою кількістю людей.',
        deletedEmpty: 'Цієї ролі ніхто не мав.',
        nobody: 'нікого',
    },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/** Own role ∪ the default role; position 40 (Head Admin) holds everything. */
function effective(r: PRole, roles: PRole[]): Grants {
    if (r.sort >= 40) return allGrants();
    const def = roles.find((x) => x.preset === 'employee');
    const g = emptyGrants();
    for (const a of AREAS) for (const x of ACTIONS) g[a][x] = r.grants[a][x] || !!def?.grants[a][x];
    return g;
}

/** A person holding role `r`, shaped for can() / outranks(). */
function holder(r: PRole, roles: PRole[], name: string): Pick<User, 'id' | 'role' | 'org_role' | 'permissions'> {
    const level = levelFor(r.sort);
    return {
        id: `holder-${r.id}`,
        role: { name: level, is_admin: r.sort >= 30, rank: r.sort },
        org_role: { id: r.id, name, color: r.color, base_role: level, preset_key: r.preset, sort: r.sort },
        permissions: effective(r, roles) as PermissionMap,
    };
}

type Where = 'list' | 'matrix';

export default function RolesPermissionsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [roles, setRoles] = useState<PRole[]>(INITIAL);
    const [people, setPeople] = useState(PEOPLE);
    const [selectedId, setSelectedId] = useState('lead');
    const [editor, setEditor] = useState<Editor>('head');
    const [newName, setNewName] = useState('');
    const [from, setFrom] = useState('');
    const [created, setCreated] = useState(0);
    const [result, setResult] = useState<{ where: Where; tone: Tone; title: string; why?: string } | null>(null);

    const sorted = [...roles].sort((a, b) => b.sort - a.sort);
    const nameOf = (r: PRole) => (r.preset ? t(`roles.levelName.${PRESET_LEVEL[r.preset]}` as TranslationKey) : (r.name ?? c.shiftLead));
    const byId = (id: string) => roles.find((r) => r.id === id)!;
    const selected = roles.find((r) => r.id === selectedId) ?? sorted[0];
    const defaultRole = roles.find((r) => r.preset === 'employee')!;
    const perm = (area: PermissionArea, action: PermissionAction) => `${t(`roles.area.${area}` as TranslationKey)} · ${t(`roles.action.${action}` as TranslationKey)}`;
    const say = (where: Where, tone: Tone, title: string, why?: string) => setResult({ where, tone, title, why });

    // The editing person: Eva (Head Admin) or Tomáš (Admin) — by the role they hold now.
    const roleOfPerson = (id: string) => byId(people.find((p) => p.id === id)!.role);
    const editorRole = roleOfPerson(editor === 'head' ? 'eva' : 'tomas');
    const editorRank = editorRole.sort;
    const editorAll = editorRank >= 40;
    const editorGrants = effective(editorRole, roles);
    const mayManage = editorAll || editorGrants.roles.write;
    const myGrants: Grants | null = editorAll ? null : editorGrants;
    const below = (r: PRole) => r.sort < editorRank;
    const locked = selected.preset === 'head_admin';
    const noRolesNote = fill(c.noRolesNote, { role: nameOf(editorRole), perm: perm('roles', 'write') });
    const frozen = locked || !below(selected) || !mayManage;

    const managed = (r: PRole, list: PRole[] = roles) => {
        const me = holder(r, list, nameOf(r));
        return people.filter((p) => {
            const pr = list.find((x) => x.id === p.role)!;
            return outranks(me, { id: p.id, role: { name: levelFor(pr.sort), is_admin: pr.sort >= 30, rank: pr.sort }, org_role: { id: pr.id, name: '', color: pr.color, base_role: levelFor(pr.sort), sort: pr.sort } });
        });
    };
    const capsOf = (r: PRole, list: PRole[]) => {
        const u = holder(r, list, nameOf(r));
        return CAPS.filter((cap) => can(u, cap));
    };
    const noRolesFor = (r: PRole) => {
        const v = { role: nameOf(r), perm: perm('roles', 'write') };
        say('list', 'error', fill(c.noRoles.title, v), fill(c.noRoles.why, v));
    };
    const noRoles = () => noRolesFor(editorRole);

    const pickEditor = (v: Editor) => {
        setEditor(v);
        if (v === 'head') return say('list', 'info', c.asHead.title, c.asHead.why);
        const r = roleOfPerson('tomas');
        if (r.sort < 40 && !effective(r, roles).roles.write) return noRolesFor(r);
        const vars = { name: 'Tomáš Král', role: nameOf(r) };
        say('list', 'info', fill(c.asAdmin.title, vars), fill(c.asAdmin.why, vars));
    };

    const select = (r: PRole) => {
        setSelectedId(r.id);
        const why = r.preset === 'head_admin' ? t('roles.lockedHint') : !mayManage ? noRolesNote : !below(r) ? t('roles.aboveYou') : r.preset === 'employee' ? t('roles.defaultHint') : c.editable;
        say('matrix', r.preset === 'head_admin' || !mayManage || !below(r) ? 'info' : 'ok', nameOf(r), why);
    };

    const toggle = (area: PermissionArea, action: PermissionAction) => {
        const r = selected;
        if (locked) return say('matrix', 'info', nameOf(r), t('roles.lockedHint'));
        if (!mayManage) return noRoles();
        if (!below(r)) return say('matrix', 'warn', nameOf(r), t('roles.aboveYou'));
        if (myGrants && !myGrants[area][action]) return say('matrix', 'error', `${c.blocked}: ${perm(area, action)}`, t('roles.cantGrant'));
        const after = toggleGrant(r.grants, area, action);
        const next = roles.map((x) => (x.id === r.id ? { ...x, grants: after } : x));
        setRoles(next);
        const on = after[area][action];
        const chained = ACTIONS.some((x) => x !== action && after[area][x] !== r.grants[area][x]);
        const before = capsOf(r, roles);
        const now = capsOf({ ...r, grants: after }, next);
        const gained = now.filter((x) => !before.includes(x)).map((x) => c.caps[x]);
        const lost = before.filter((x) => !now.includes(x)).map((x) => c.caps[x]);
        const parts: string[] = [];
        if (chained) parts.push(on ? c.chainOn : c.chainOff);
        if (gained.length) parts.push(fill(c.nowCan, { list: gained.join('; ') }));
        if (lost.length) parts.push(fill(c.nowCant, { list: lost.join('; ') }));
        if (!gained.length && !lost.length) {
            const same = JSON.stringify(effective(r, roles)[area]) === JSON.stringify(effective({ ...r, grants: after }, next)[area]);
            parts.push(same && r.preset !== 'employee' ? c.fromDefault : fill(c.affects, { hint: t(`roles.areaHint.${area}` as TranslationKey) }));
        }
        if (r.preset === 'employee') parts.push(c.everyone);
        say('matrix', on ? 'ok' : 'warn', fill(on ? c.granted : c.removed, { perm: perm(area, action), role: nameOf(r) }), parts.join(' '));
    };

    const move = (r: PRole, up: boolean) => {
        if (!mayManage) return noRoles();
        if (r.preset === 'head_admin') return say('list', 'error', nameOf(r), c.headTop);
        if (r.preset === 'employee') return say('list', 'error', nameOf(r), c.defaultBottom);
        const movable = sorted.filter((x) => x.preset !== 'head_admin' && x.preset !== 'employee');
        const i = movable.findIndex((x) => x.id === r.id);
        const nb = movable[up ? i - 1 : i + 1];
        if (!nb) return say('list', 'info', nameOf(r), c.atEdge);
        if (!below(r) || !below(nb)) return say('list', 'error', nameOf(r), c.onlyBelow);
        const next = roles.map((x) => (x.id === r.id ? { ...x, sort: nb.sort } : x.id === nb.id ? { ...x, sort: r.sort } : x));
        setRoles(next);
        const moved = next.find((x) => x.id === r.id)!;
        const list = managed(moved, next).map((p) => p.name);
        say('list', 'ok', fill(up ? c.movedUp : c.movedDown, { role: nameOf(r), other: nameOf(nb) }), fill(c.movedWhy, { role: nameOf(r), list: list.join(', ') || c.nobody }));
    };

    const create = () => {
        if (!mayManage) return noRoles();
        const name = newName.trim();
        if (!name) return say('list', 'error', t('roles.new'), t('roles.nameRequired'));
        if (roles.some((r) => nameOf(r).toLowerCase() === name.toLowerCase())) return say('list', 'error', name, t('roles.nameTaken'));
        // org_roles_position: the lowest free slot below your own role.
        const cap = Math.min(editorRank, 40) - 1;
        let slot = -1;
        for (let s = 0; s <= cap; s++) if (!roles.some((r) => r.sort === s)) { slot = s; break; }
        if (slot < 0) return say('list', 'error', name, t('roles.noRoom'));
        const tpl = roles.find((r) => r.id === from);
        const g = tpl ? (JSON.parse(JSON.stringify(tpl.grants)) as Grants) : emptyGrants();
        if (myGrants) for (const a of AREAS) for (const x of ACTIONS) if (!myGrants[a][x]) g[a][x] = false;
        const id = `new-${created}`;
        setRoles([...roles, { id, preset: null, name, color: ROLE_COLORS[(created + 4) % ROLE_COLORS.length], sort: slot, grants: g }]);
        setCreated((n) => n + 1);
        setSelectedId(id);
        setNewName('');
        setFrom('');
        say('list', 'ok', fill(c.created, { name }), `${fill(c.createdWhy, { default: nameOf(defaultRole) })}${tpl ? ` ${t('roles.startFromHint')}` : ''}`);
    };

    const remove = () => {
        const r = selected;
        if (!mayManage) return noRoles();
        if (!below(r)) return say('matrix', 'warn', nameOf(r), t('roles.aboveYou'));
        const movers = people.filter((p) => p.role === r.id);
        setPeople(people.map((p) => (p.role === r.id ? { ...p, role: defaultRole.id } : p)));
        setRoles(roles.filter((x) => x.id !== r.id));
        setSelectedId(defaultRole.id);
        say(
            'list',
            'ok',
            `${t('roles.deleted')} (${nameOf(r)})`,
            movers.length ? `${t('roles.deleteMoves', { n: movers.length, role: nameOf(defaultRole) })} ${movers.map((p) => p.name).join(', ')}.` : c.deletedEmpty,
        );
    };

    const summary = (r: PRole) => {
        if (r.preset === 'head_admin') return t('roles.everything');
        const granted = AREAS.filter((a) => r.grants[a].read);
        return granted.length ? granted.map((a) => t(`roles.area.${a}` as TranslationKey)).join(' · ') : t('roles.ownOnly');
    };

    const selCaps = capsOf(selected, roles);
    const holders = people.filter((p) => p.role === selected.id);
    const under = managed(selected);
    const powers = (
        [
            ['members.manage', c.pw.members],
            ['wages.edit', c.pw.wages],
            ['timesheets.edit', c.pw.timesheets],
        ] as const
    )
        .filter(([cap]) => selCaps.includes(cap))
        .map(([, label]) => label);
    const outcome = (where: Where) => result?.where === where && <Outcome tone={result.tone} title={result.title} why={result.why} />;

    const arrow = (r: PRole, up: boolean) => (
        <button
            type="button"
            aria-label={`${up ? t('roles.moveUp') : t('roles.moveDown')}: ${nameOf(r)}`}
            title={up ? t('roles.moveUp') : t('roles.moveDown')}
            onClick={() => move(r, up)}
            className={`grid h-4.5 w-7 place-items-center rounded-md text-ink-soft hover:bg-ink/6 hover:text-ink dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`}
        >
            {up ? <CaretUpIcon weight="bold" className="size-3.5" /> : <CaretDownIcon weight="bold" className="size-3.5" />}
        </button>
    );

    const editorOptions: { value: Editor; label: string }[] = [
        { value: 'head', label: `Eva · ${t('roles.levelName.Head Admin')}` },
        { value: 'admin', label: `Tomáš · ${t('roles.levelName.Admin')}` },
    ];

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP'S LIST: Team → Roles */}
            <Panel title={t('roles.tab')}>
                <Choice label={c.editingAs} value={editor} onChange={pickEditor} options={editorOptions} />
                {!mayManage && <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-caption text-pretty text-amber-800 dark:text-amber-200">{noRolesNote}</p>}
                <ul className="divide-y divide-ink/6 overflow-hidden rounded-xl bg-white/70 ring-1 ring-ink/5 dark:divide-white/6 dark:bg-white/5 dark:ring-white/6">
                    {sorted.map((r) => {
                        const n = people.filter((p) => p.role === r.id).length;
                        const on = r.id === selected.id;
                        return (
                            <li key={r.id} className={`flex items-center gap-1 pr-2 ${on ? 'bg-emerald-500/8' : ''}`}>
                                <span className="flex shrink-0 flex-col pl-1">
                                    {arrow(r, true)}
                                    {arrow(r, false)}
                                </span>
                                <button
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => select(r)}
                                    className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2 pl-1 text-left ${FOCUS}`}
                                >
                                    <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden="true" />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center gap-1.5 text-meta font-semibold text-ink dark:text-white">
                                            <span className="break-words">{nameOf(r)}</span>
                                            {r.preset === 'head_admin' && <LockSimpleIcon weight="bold" aria-hidden="true" className="size-3 text-ink-soft" />}
                                            {r.preset === 'employee' && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-ink/6 px-1.5 py-px text-caption font-semibold text-ink-soft dark:bg-white/8 dark:text-slate-300">
                                                    <UsersThreeIcon weight="bold" aria-hidden="true" className="size-3" />
                                                    {t('roles.default')}
                                                </span>
                                            )}
                                            {!r.preset && (
                                                <span className="rounded-full bg-emerald-500/12 px-1.5 py-px text-caption font-semibold text-emerald-700 dark:text-emerald-300">{t('roles.custom')}</span>
                                            )}
                                        </span>
                                        <span className="line-clamp-2 text-caption text-ink-soft dark:text-slate-400">{summary(r)}</span>
                                    </span>
                                    <span className="shrink-0 text-caption text-ink-soft tabular-nums dark:text-slate-400">{t(peopleKey(n, language), { n })}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('roles.hierarchyHint')}</p>

                <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <p className="text-meta font-semibold text-ink dark:text-white">{t('roles.new')}</p>
                    <div className="grid gap-2 @md:grid-cols-2">
                        <input
                            value={newName}
                            maxLength={40}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder={t('roles.namePh')}
                            aria-label={t('roles.name')}
                            className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                        />
                        <select
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            aria-label={t('roles.startFrom')}
                            className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-2.5 text-sm text-ink outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        >
                            <option value="">
                                {t('roles.startFrom')}: {t('roles.startBlank')}
                            </option>
                            {sorted
                                .filter((r) => r.preset !== 'head_admin')
                                .map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {t('roles.startFrom')}: {nameOf(r)}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <Action quiet icon={PlusIcon} onClick={create}>
                        {t('roles.new')}
                    </Action>
                </div>
                {outcome('list')}
            </Panel>

            {/* THE ROLE EDITOR: permission matrix of the picked role */}
            <Panel title={`${t('roles.permissions')} · ${nameOf(selected)}`}>
                {(locked || selected.preset === 'employee' || (!below(selected) && mayManage)) && (
                    <p className="flex items-start gap-1.5 rounded-lg bg-ink/4 px-2.5 py-2 text-caption text-pretty text-ink-soft dark:bg-white/4 dark:text-slate-400">
                        <LockSimpleIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                        {locked ? t('roles.lockedHint') : !below(selected) ? t('roles.aboveYou') : t('roles.defaultHint')}
                    </p>
                )}
                <div className="overflow-hidden rounded-xl ring-1 ring-ink/8 dark:ring-white/8">
                    <table className="w-full text-meta">
                        <thead>
                            <tr className="bg-ink/4 dark:bg-white/4">
                                <th scope="col" className="px-2.5 py-1.5 text-left text-caption font-semibold text-ink-soft dark:text-slate-400">
                                    {t('roles.area')}
                                </th>
                                {ACTIONS.map((a) => (
                                    <th key={a} scope="col" className="w-12 px-0.5 py-1.5 text-center text-caption font-semibold text-ink-soft @md:w-16 dark:text-slate-400">
                                        {t(`roles.action.${a}` as TranslationKey)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {AREAS.map((area) => (
                                <tr key={area} className="border-t border-ink/6 dark:border-white/6">
                                    <th scope="row" className="px-2.5 py-1 text-left font-normal" title={t(`roles.areaHint.${area}` as TranslationKey)}>
                                        <span className="block font-semibold break-words text-ink dark:text-white">{t(`roles.area.${area}` as TranslationKey)}</span>
                                        <span className="hidden text-caption text-ink-soft @md:block dark:text-slate-400">{t(`roles.areaHint.${area}` as TranslationKey)}</span>
                                    </th>
                                    {ACTIONS.map((a) => {
                                        const on = locked || selected.grants[area][a];
                                        const grey = !locked && (frozen || (!!myGrants && !myGrants[area][a]));
                                        return (
                                            <td key={a} className="px-0.5 py-1">
                                                <button
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={on}
                                                    aria-disabled={frozen || (!!myGrants && !myGrants[area][a])}
                                                    aria-label={perm(area, a)}
                                                    onClick={() => toggle(area, a)}
                                                    className={`mx-auto flex size-7 items-center justify-center rounded-lg transition-colors ${FOCUS} ${
                                                        on ? 'bg-emerald-600 text-white' : 'bg-ink/6 text-transparent hover:bg-ink/10 dark:bg-white/8 dark:hover:bg-white/12'
                                                    } ${grey ? 'opacity-40' : ''}`}
                                                >
                                                    <CheckIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                                </button>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{myGrants ? t('roles.matrixHintOwn') : t('roles.matrixHint')}</p>
                {selected.preset !== 'head_admin' && selected.preset !== 'employee' && (
                    <div className="space-y-1">
                        <Action quiet icon={TrashIcon} onClick={remove}>
                            {t('roles.delete')}
                        </Action>
                        {holders.length > 0 && (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('roles.deleteMoves', { n: holders.length, role: nameOf(defaultRole) })}</p>
                        )}
                    </div>
                )}
                {outcome('matrix')}
            </Panel>

            {/* PLAIN WORDS: what a person in this role can do, and over whom */}
            <Panel title={fill(c.what, { role: nameOf(selected) })} className="@2xl:col-span-2">
                <div className="grid gap-3 @md:grid-cols-2">
                    <div className="space-y-1">
                        <p className="text-meta font-semibold text-ink dark:text-white">{c.can}</p>
                        <ul className="space-y-1">
                            {[c.own, ...selCaps.map((x) => c.caps[x])].map((line) => (
                                <li key={line} className="flex items-start gap-1.5 text-caption text-pretty text-ink dark:text-slate-200">
                                    <CheckIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    {line}
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="space-y-1">
                        <p className="text-meta font-semibold text-ink dark:text-white">{c.cant}</p>
                        {CAPS.filter((x) => !selCaps.includes(x)).length === 0 ? (
                            <p className="text-caption text-ink-soft dark:text-slate-400">—</p>
                        ) : (
                            <ul className="space-y-1">
                                {CAPS.filter((x) => !selCaps.includes(x)).map((x) => (
                                    <li key={x} className="flex items-start gap-1.5 text-caption text-pretty text-ink-soft dark:text-slate-400">
                                        <XIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                                        {c.caps[x]}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
                <div className="grid gap-3 border-t border-ink/5 pt-2.5 @md:grid-cols-2 dark:border-white/6">
                    <div className="space-y-1.5">
                        <p className="text-meta font-semibold text-ink dark:text-white">{c.holders}</p>
                        <p className="text-caption text-ink dark:text-slate-200">{holders.map((p) => p.name).join(', ') || '—'}</p>
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-meta font-semibold text-ink dark:text-white">{c.below}</p>
                        {under.length === 0 ? (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{c.nobodyBelow}</p>
                        ) : (
                            <>
                                <div className="flex flex-wrap gap-1">
                                    {under.map((p) => (
                                        <span key={p.id} className="rounded-full bg-ink/4 px-2 py-0.5 text-caption text-ink dark:bg-white/6 dark:text-slate-200">
                                            {p.name} · {nameOf(byId(p.role))}
                                        </span>
                                    ))}
                                </div>
                                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">
                                    {powers.length ? fill(c.belowPower, { what: powers.join(', ') }) : c.belowNoPower}
                                </p>
                            </>
                        )}
                    </div>
                </div>
            </Panel>
        </div>
    );
}
