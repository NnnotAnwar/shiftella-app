/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import {
  CheckIcon,
  CircleIcon,
  EyeIcon,
  MapPinIcon,
  PushPinIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import type { Language, TranslationKey } from "@shared/i18n/translations";
import { usePreferences } from "@shared/preferences/PreferencesContext";
import { formatDateShort } from "@shared/utils/date";
import { locName, type LocId } from "./attendanceKit";
import { FOCUS } from "./kit";

/**
 * --- ANNOUNCEMENT PLAYGROUNDS: shared sample + rules (read-announcements, post-announcement) ---
 * The sample café's team (location rosters, roles, notification channels), its
 * announcements and the audience rules. The rules live in SQL in the app and
 * are mirrored here (keep in step with migration 20261124180000_announcement_audience):
 *   - inAudience   ← public.in_announcement_audience: the role must match (if set)
 *                    and the person must be on the location's roster (if set);
 *                    neither set = the whole organization.
 *   - canSee       ← policy announcements_select: the audience, the author and
 *                    everyone who may post (announcements · change) see it.
 *   - audienceOf   ← announcement_audience_ids / announcement_reach: the
 *                    audience without the author (who is never notified or counted).
 *   - readersOf    ← announcement_readers: unread first, then by name.
 * Pushes go out on a NEW post only (trigger notify_new_announcement, AFTER
 * INSERT, 20261026120000); Telegram follows its own "announcements" switch.
 * Fixed dates (Dec 2026), never the real clock.
 */

export type PersonId = "eva" | "tomas" | "klara" | "jakub";
export type RoleId = "employee" | "manager" | "admin";

export interface Member {
  id: PersonId;
  name: string;
  role: RoleId;
  roster: LocId[];
  /** profiles.push_enabled — announcements have no category, only this switch. */
  push: boolean;
  /** Telegram linked with its "announcements" switch on. */
  telegram: boolean;
}

export const TEAM: Member[] = [
  {
    id: "eva",
    name: "Eva Dvořáková",
    role: "employee",
    roster: ["karlin"],
    push: true,
    telegram: true,
  },
  {
    id: "tomas",
    name: "Tomáš Král",
    role: "employee",
    roster: ["karlin", "vinohrady"],
    push: true,
    telegram: false,
  },
  {
    id: "klara",
    name: "Klára Horáková",
    role: "manager",
    roster: ["vinohrady"],
    push: false,
    telegram: true,
  },
  {
    id: "jakub",
    name: "Jakub Marek",
    role: "admin",
    roster: ["karlin", "vinohrady"],
    push: true,
    telegram: true,
  },
];
export const member = (id: PersonId) => TEAM.find((m) => m.id === id)!;

/** The organization roles (the presets' names, translated like the app). */
export const ROLES: RoleId[] = ["employee", "manager", "admin"];
export const ROLE_KEY: Record<RoleId, TranslationKey> = {
  employee: "roles.levelName.Employee",
  manager: "roles.levelName.Manager",
  admin: "roles.levelName.Admin",
};
/** Admin preset holds announcements · change (post, edit, pin, delete). */
const mayPost = (m: Member) => m.role === "admin";

/** Sample text is per language; text someone types in the playground is plain. */
export type Text = string | Record<Language, string>;
export const say = (v: Text, l: Language) => (typeof v === "string" ? v : v[l]);

export interface Ann {
  id: string;
  title: Text;
  body: Text;
  locationId: LocId | null;
  roleId: RoleId | null;
  pinned: boolean;
  /** Local wall-clock ISO, no zone. */
  createdAt: string;
  authorId: PersonId;
  readBy: PersonId[];
}

export const inAudience = (
  m: Member,
  locationId: LocId | null,
  roleId: RoleId | null,
) =>
  (roleId === null || m.role === roleId) &&
  (locationId === null || m.roster.includes(locationId));

export const canSee = (m: Member, a: Ann) =>
  mayPost(m) || a.authorId === m.id || inAudience(m, a.locationId, a.roleId);

/** Who it is for (= who gets notified and who the read count counts), author excluded. */
export const audienceOf = (
  a: Pick<Ann, "locationId" | "roleId" | "authorId">,
) =>
  TEAM.filter(
    (m) => m.id !== a.authorId && inAudience(m, a.locationId, a.roleId),
  );

export const reachOf = (a: Ann) => {
  const aud = audienceOf(a);
  return {
    readers: aud.filter((m) => a.readBy.includes(m.id)).length,
    audience: aud.length,
  };
};

export const readersOf = (a: Ann) =>
  audienceOf(a).sort(
    (x, y) =>
      Number(a.readBy.includes(x.id)) - Number(a.readBy.includes(y.id)) ||
      x.name.localeCompare(y.name),
  );

/** The list order: pinned on top, then newest first. */
export const sortFeed = (list: Ann[]) =>
  [...list].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      b.createdAt.localeCompare(a.createdAt),
  );

export const SAMPLE: Ann[] = [
  {
    id: "xmas",
    title: {
      cs: "Otevírací doba o Vánocích",
      en: "Opening hours over Christmas",
      sk: "Otváracie hodiny cez Vianoce",
      uk: "Графік роботи на Різдво",
    },
    body: {
      cs: "24. 12. zavíráme ve 14:00, 25. a 26. 12. máme zavřeno. Od 27. 12. jedeme normálně. Děkujeme všem, kdo slouží!",
      en: "On 24 Dec we close at 14:00; on 25 and 26 Dec we’re closed. Normal hours again from 27 Dec. Thanks to everyone working!",
      sk: "24. 12. zatvárame o 14:00, 25. a 26. 12. máme zatvorené. Od 27. 12. ideme normálne. Ďakujeme všetkým, ktorí slúžia!",
      uk: "24.12 зачиняємося о 14:00, 25 і 26.12 не працюємо. З 27.12 — як завжди. Дякуємо всім, хто працює!",
    },
    locationId: null,
    roleId: null,
    pinned: true,
    createdAt: "2026-12-14T09:00:00",
    authorId: "jakub",
    readBy: ["tomas", "klara"],
  },
  {
    id: "machine",
    title: {
      cs: "Nový kávovar v Karlíně",
      en: "New espresso machine in Karlín",
      sk: "Nový kávovar v Karlíne",
      uk: "Нова кавомашина в Karlín",
    },
    body: {
      cs: "V úterý 22. 12. v 9:00 je krátké zaškolení na nový kávovar. Přijďte prosím všichni z Karlína, zabere to 20 minut.",
      en: "Short training on the new machine on Tue 22 Dec at 9:00. Everyone from Karlín, please come — it takes 20 minutes.",
      sk: "V utorok 22. 12. o 9:00 je krátke zaškolenie na nový kávovar. Príďte, prosím, všetci z Karlína, zaberie to 20 minút.",
      uk: "У вівторок 22.12 о 9:00 коротке навчання на новій кавомашині. Прийдіть, будь ласка, усі з Karlín — це 20 хвилин.",
    },
    locationId: "karlin",
    roleId: null,
    pinned: false,
    createdAt: "2026-12-18T15:20:00",
    authorId: "jakub",
    readBy: [],
  },
  {
    id: "stock",
    title: {
      cs: "Inventura na Vinohradech",
      en: "Stocktaking in Vinohrady",
      sk: "Inventúra na Vinohradoch",
      uk: "Інвентаризація у Vinohrady",
    },
    body: {
      cs: "V sobotu 2. 1. po zavíračce děláme inventuru. Počítejte prosím s hodinou navíc, zapíše se do docházky.",
      en: "On Sat 2 Jan we do the stocktake after closing. Please plan an extra hour — it goes into your timesheet.",
      sk: "V sobotu 2. 1. po zatvorení robíme inventúru. Počítajte, prosím, s hodinou navyše, zapíše sa do dochádzky.",
      uk: "У суботу 2.01 після закриття робимо інвентаризацію. Розраховуйте, будь ласка, на годину довше — її запишуть у табель.",
    },
    locationId: "vinohrady",
    roleId: null,
    pinned: false,
    createdAt: "2026-12-19T11:00:00",
    authorId: "jakub",
    readBy: ["tomas"],
  },
  {
    id: "rota",
    title: {
      cs: "Rozpis na leden ke kontrole",
      en: "January rota ready to check",
      sk: "Rozpis na január na kontrolu",
      uk: "Графік на січень — на перевірку",
    },
    body: {
      cs: "Návrh rozpisu na leden je hotový. Projděte ho prosím do středy 23. 12., pak ho zveřejním.",
      en: "The draft rota for January is done. Please look through it by Wed 23 Dec, then I’ll publish it.",
      sk: "Návrh rozpisu na január je hotový. Prejdite ho, prosím, do stredy 23. 12., potom ho zverejním.",
      uk: "Чернетка графіка на січень готова. Перегляньте її, будь ласка, до середи 23.12, потім я його опублікую.",
    },
    locationId: null,
    roleId: "manager",
    pinned: false,
    createdAt: "2026-12-17T08:45:00",
    authorId: "jakub",
    readBy: [],
  },
  {
    id: "party",
    title: {
      cs: "Firemní večírek 8. ledna",
      en: "Team party on 8 January",
      sk: "Firemný večierok 8. januára",
      uk: "Корпоратив 8 січня",
    },
    body: {
      cs: "Slavíme v pátek 8. 1. od 19:00 na Vinohradech. Partneři vítáni, dejte vědět do konce roku.",
      en: "We celebrate on Fri 8 Jan from 19:00 in Vinohrady. Partners welcome — let me know by the end of the year.",
      sk: "Oslavujeme v piatok 8. 1. od 19:00 na Vinohradoch. Partneri vítaní, dajte vedieť do konca roka.",
      uk: "Святкуємо в пʼятницю 8.01 з 19:00 у Vinohrady. Партнери — ласкаво просимо, дайте знати до кінця року.",
    },
    locationId: null,
    roleId: null,
    pinned: false,
    createdAt: "2026-12-10T17:00:00",
    authorId: "jakub",
    readBy: ["eva", "tomas", "klara"],
  },
];

/** "📍 Karlín · Manager" on a card; nothing for a whole-organization notice (AudienceLabel). */
export function AudienceTag({
  locationId,
  roleId,
}: {
  locationId: LocId | null;
  roleId: RoleId | null;
}) {
  const { t } = usePreferences();
  if (!locationId && !roleId) return null;
  return (
    <span className="text-caption mt-1 flex w-fit max-w-full items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
      {locationId ? (
        <MapPinIcon
          weight="fill"
          aria-hidden="true"
          className="size-3 shrink-0"
        />
      ) : (
        <UsersThreeIcon
          weight="fill"
          aria-hidden="true"
          className="size-3 shrink-0"
        />
      )}
      {[
        locationId ? locName(locationId) : null,
        roleId ? t(ROLE_KEY[roleId]) : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    </span>
  );
}

/** The inside of an announcement card, as the app draws it (spans only: it may sit inside a button). */
export function AnnouncementBody({ a, isNew }: { a: Ann; isNew: boolean }) {
  const { language, t } = usePreferences();
  return (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="block min-w-0">
          {a.pinned && (
            <span className="text-caption mb-0.5 flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
              <PushPinIcon
                weight="fill"
                aria-hidden="true"
                className="size-3.5"
              />
              {t("announcements.pinned")}
            </span>
          )}
          <span className="text-meta text-ink block font-semibold text-pretty break-words dark:text-white">
            {say(a.title, language)}
          </span>
          <AudienceTag locationId={a.locationId} roleId={a.roleId} />
        </span>
        {isNew && (
          <span className="text-caption shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
            {t("announcements.new")}
          </span>
        )}
      </span>
      <span className="text-caption text-ink-soft mt-1 block text-pretty break-words whitespace-pre-wrap dark:text-slate-300">
        {say(a.body, language)}
      </span>
      <span className="text-caption text-ink-soft/80 mt-1.5 block dark:text-slate-400">
        {t("announcements.postedBy", { name: member(a.authorId).name })} ·{" "}
        {formatDateShort(a.createdAt)}
      </span>
    </>
  );
}

/** “…” / „…“ / «…» around a quoted title. */
export const QUOTES: Record<Language, [string, string]> = {
  cs: ["„", "“"],
  sk: ["„", "“"],
  en: ["“", "”"],
  uk: ["«", "»"],
};
export const quote = (s: string, l: Language) =>
  `${QUOTES[l][0]}${s}${QUOTES[l][1]}`;

/** Posters: "👁 2 / 3", tap for who has (✓) and hasn't (○) read it. `onPick` lets a tester "open" it as someone. */
export function ReachToggle({
  a,
  onPick,
  pickHint,
}: {
  a: Ann;
  onPick?: (id: PersonId) => void;
  pickHint?: string;
}) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const { readers, audience } = reachOf(a);
  const label = t("announcements.readBy", { read: readers, total: audience });
  const list = readersOf(a);
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={label}
        className={`text-caption text-ink-soft hover:bg-ink/5 -ml-1.5 inline-flex h-7 items-center gap-1 rounded-full px-1.5 font-semibold tabular-nums dark:text-slate-400 dark:hover:bg-white/6 ${FOCUS}`}
      >
        <EyeIcon weight="bold" aria-hidden="true" className="size-3.5" />
        <span aria-hidden="true">
          {readers} / {audience}
        </span>
        <span className="sr-only">{label}</span>
      </button>
      {open && (
        <div className="bg-ink/4 mt-1 space-y-1 rounded-lg p-2 dark:bg-white/4">
          <p className="text-caption text-ink font-semibold dark:text-white">
            {t("announcements.readersTitle")}
          </p>
          {onPick && pickHint && list.some((m) => !a.readBy.includes(m.id)) && (
            <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
              {pickHint}
            </p>
          )}
          {list.length === 0 && (
            <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
              {t("announcements.audienceNobody")}
            </p>
          )}
          <ul className="space-y-0.5">
            {list.map((m) => {
              const read = a.readBy.includes(m.id);
              const row = (
                <>
                  {read ? (
                    <CheckIcon
                      weight="bold"
                      aria-label={t("announcements.read")}
                      className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    />
                  ) : (
                    <CircleIcon
                      aria-label={t("announcements.notRead")}
                      className="text-ink-soft/60 size-3.5 shrink-0 dark:text-slate-500"
                    />
                  )}
                  <span
                    className={
                      read
                        ? "text-ink dark:text-slate-200"
                        : "text-ink-soft dark:text-slate-400"
                    }
                  >
                    {m.name}
                  </span>
                </>
              );
              return (
                <li key={m.id}>
                  {onPick && !read ? (
                    <button
                      type="button"
                      onClick={() => onPick(m.id)}
                      className={`text-caption -mx-1 flex min-h-7 items-center gap-1.5 rounded-md px-1 text-left underline decoration-dotted underline-offset-2 hover:bg-emerald-500/10 ${FOCUS}`}
                    >
                      {row}
                    </button>
                  ) : (
                    <span className="text-caption flex min-h-7 items-center gap-1.5">
                      {row}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
