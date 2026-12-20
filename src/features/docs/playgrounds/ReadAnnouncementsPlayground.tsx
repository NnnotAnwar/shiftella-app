import { useState } from "react";
import { MegaphoneIcon } from "@phosphor-icons/react";
import type { Language } from "@shared/i18n/translations";
import { usePreferences } from "@shared/preferences/PreferencesContext";
import { locName } from "./attendanceKit";
import {
  AnnouncementBody,
  ROLE_KEY,
  ReachToggle,
  SAMPLE,
  canSee,
  fill,
  member,
  quote,
  reachOf,
  say,
  sortFeed,
  type Ann,
  type PersonId,
} from "./announcementKit";
import { Choice, FOCUS, Outcome, Panel, type Tone } from "./kit";

/**
 * --- PLAYGROUND: reading announcements (article read-announcements) ---
 * The team feed as one of three members (each on different location rosters):
 * the menu number, the Dashboard banner (the newest unread post), the cards
 * with their New / Pinned labels, and — on the side — what the manager who
 * posted them sees: "read 2 / 3" and who has read it. Tapping a card marks it
 * read, like the app (announcement_reads). Who sees which post follows the
 * database rule (see ./announcementKit), so location / role notices stay
 * hidden from people outside their audience.
 */

interface Copy {
  who: string;
  whoHint: string;
  app: string;
  menu: string;
  dashboard: string;
  allRead: string;
  feedOf: string;
  hiddenBtn: string;
  poster: string;
  posterHint: string;
  read: { title: string; why: string; whyZero: string; pinned: string };
  again: { title: string; why: string };
  banner: { title: string; why: string };
  switched: { title: string; why: string; everyone: string };
  hidden: { title: string; why: string; notLoc: string; notRole: string };
}

const COPY: Record<Language, Copy> = {
  cs: {
    who: "Kdo jste?",
    whoHint: "{locs} · {role}",
    app: "Aplikace",
    menu: "Menu",
    dashboard: "Nástěnka",
    allRead: "Vše přečteno — Nástěnka žádné oznámení neukazuje.",
    feedOf: "Oznámení, která vidí {name}",
    hiddenBtn: "Proč {name} nevidí další {n}?",
    poster: "Co vidí Jakub Marek (Admin, autor)",
    posterHint: "Klepnutím na počítadlo uvidíte, kdo už četl.",
    read: {
      title: "Označeno jako přečtené",
      why: "Štítek {new} zmizel a číslo v menu kleslo na {n}. Jakubovi se počítadlo změnilo na {r} / {a}.",
      whyZero:
        "Štítek {new} zmizel a nic dalšího nepřečteného nezbývá, takže číslo v menu i oznámení na Nástěnce zmizely. Jakubovi se počítadlo změnilo na {r} / {a}.",
      pinned: "Připnuté oznámení zůstává nahoře i po přečtení.",
    },
    again: {
      title: "Už přečteno",
      why: "Přečtení se zapisuje jen jednou — další klepnutí nic nemění.",
    },
    banner: {
      title: "Otevřeno z Nástěnky",
      why: "Klepnutí na oznámení na Nástěnce otevře Oznámení a zároveň ho označí jako přečtené. Pak se ukáže další nepřečtené, pokud nějaké je.",
    },
    switched: {
      title: "Teď jste {name}",
      why: "{name} vidí {seen} z {total} oznámení: ta pro všechny{extra}. Nepřečtená: {n}.",
      everyone: ", pro {locs} a pro roli {role}",
    },
    hidden: {
      title: "Tohle {name} neuvidí",
      why: "Oznámení pro místo nebo roli vidí jen lidé z toho místa (jeho soupisky) nebo s tou rolí. Nepřijde jim ani upozornění.",
      notLoc: "jen pro {loc} — {name} na tomto místě nepracuje",
      notRole: "jen pro roli {role}",
    },
  },
  en: {
    who: "Who are you?",
    whoHint: "{locs} · {role}",
    app: "The app",
    menu: "Menu",
    dashboard: "Dashboard",
    allRead: "All read — the Dashboard shows no announcement.",
    feedOf: "Announcements {name} can see",
    hiddenBtn: "Why can’t {name} see the other {n}?",
    poster: "What Jakub Marek sees (Admin, the author)",
    posterHint: "Tap the counter to see who has read it.",
    read: {
      title: "Marked as read",
      why: "The {new} label is gone and the number in the menu dropped to {n}. Jakub’s counter changed to {r} / {a}.",
      whyZero:
        "The {new} label is gone and nothing else is unread, so the menu number and the Dashboard announcement are gone too. Jakub’s counter changed to {r} / {a}.",
      pinned: "A pinned announcement stays on top even after it’s read.",
    },
    again: {
      title: "Already read",
      why: "Reading is recorded once — tapping again changes nothing.",
    },
    banner: {
      title: "Opened from the Dashboard",
      why: "Tapping the announcement on the Dashboard opens Announcements and marks it read at the same time. The next unread one shows there, if any.",
    },
    switched: {
      title: "You’re now {name}",
      why: "{name} sees {seen} of {total} announcements: the ones for everyone{extra}. Unread: {n}.",
      everyone: ", for {locs} and for the role {role}",
    },
    hidden: {
      title: "{name} won’t see these",
      why: "A notice for a location or role is seen only by people on that location’s roster or with that role. They don’t get a notification either.",
      notLoc: "only for {loc} — {name} doesn’t work there",
      notRole: "only for the role {role}",
    },
  },
  sk: {
    who: "Kto ste?",
    whoHint: "{locs} · {role}",
    app: "Aplikácia",
    menu: "Menu",
    dashboard: "Nástenka",
    allRead: "Všetko prečítané — Nástenka žiadny oznam neukazuje.",
    feedOf: "Oznamy, ktoré vidí {name}",
    hiddenBtn: "Prečo {name} nevidí ďalšie {n}?",
    poster: "Čo vidí Jakub Marek (Admin, autor)",
    posterHint: "Ťuknutím na počítadlo uvidíte, kto už čítal.",
    read: {
      title: "Označené ako prečítané",
      why: "Štítok {new} zmizol a číslo v menu kleslo na {n}. Jakubovi sa počítadlo zmenilo na {r} / {a}.",
      whyZero:
        "Štítok {new} zmizol a nič ďalšie neprečítané nezostáva, takže číslo v menu aj oznam na Nástenke zmizli. Jakubovi sa počítadlo zmenilo na {r} / {a}.",
      pinned: "Pripnutý oznam zostáva hore aj po prečítaní.",
    },
    again: {
      title: "Už prečítané",
      why: "Prečítanie sa zapisuje len raz — ďalšie ťuknutie nič nemení.",
    },
    banner: {
      title: "Otvorené z Nástenky",
      why: "Ťuknutie na oznam na Nástenke otvorí Oznamy a zároveň ho označí ako prečítaný. Potom sa ukáže ďalší neprečítaný, ak nejaký je.",
    },
    switched: {
      title: "Teraz ste {name}",
      why: "{name} vidí {seen} z {total} oznamov: tie pre všetkých{extra}. Neprečítané: {n}.",
      everyone: ", pre {locs} a pre rolu {role}",
    },
    hidden: {
      title: "Toto {name} neuvidí",
      why: "Oznam pre miesto alebo rolu vidia len ľudia z toho miesta (jeho súpisky) alebo s tou rolou. Nepríde im ani upozornenie.",
      notLoc: "len pre {loc} — {name} na tomto mieste nepracuje",
      notRole: "len pre rolu {role}",
    },
  },
  uk: {
    who: "Хто ви?",
    whoHint: "{locs} · {role}",
    app: "Застосунок",
    menu: "Меню",
    dashboard: "Панель",
    allRead: "Усе прочитано — на Панелі оголошення немає.",
    feedOf: "Оголошення, які бачить {name}",
    hiddenBtn: "Чому {name} не бачить ще {n}?",
    poster: "Що бачить Jakub Marek (Адмін, автор)",
    posterHint: "Натисніть лічильник, щоб побачити, хто вже прочитав.",
    read: {
      title: "Позначено прочитаним",
      why: "Позначка {new} зникла, а число в меню зменшилося до {n}. Лічильник у Jakub став {r} / {a}.",
      whyZero:
        "Позначка {new} зникла, а непрочитаного більше немає, тож число в меню й оголошення на Панелі теж зникли. Лічильник у Jakub став {r} / {a}.",
      pinned: "Закріплене оголошення лишається вгорі й після прочитання.",
    },
    again: {
      title: "Уже прочитано",
      why: "Прочитання записується один раз — повторне натискання нічого не змінює.",
    },
    banner: {
      title: "Відкрито з Панелі",
      why: "Натискання на оголошення на Панелі відкриває Оголошення й одразу позначає його прочитаним. Далі там зʼявиться наступне непрочитане, якщо воно є.",
    },
    switched: {
      title: "Тепер ви — {name}",
      why: "{name} бачить {seen} з {total} оголошень: ті, що для всіх{extra}. Непрочитаних: {n}.",
      everyone: ", для {locs} і для ролі {role}",
    },
    hidden: {
      title: "{name} цього не побачить",
      why: "Оголошення для локації чи ролі бачать лише люди зі списку цієї локації або з цією роллю. Сповіщення їм теж не надходить.",
      notLoc: "лише для {loc} — {name} там не працює",
      notRole: "лише для ролі {role}",
    },
  },
};

type Reader = Exclude<PersonId, "jakub">;
const READERS: Reader[] = ["eva", "tomas", "klara"];

interface Result {
  /** Where the note shows: under a card (its id) or at the top. */
  at: string;
  tone: Tone;
  title: string;
  why: string;
  list?: string[];
}

export default function ReadAnnouncementsPlayground() {
  const { language, t } = usePreferences();
  const c = COPY[language];
  const [anns, setAnns] = useState<Ann[]>(SAMPLE);
  const [who, setWho] = useState<Reader>("eva");
  const [result, setResult] = useState<Result | null>(null);

  const me = member(who);
  const first = me.name.split(" ")[0];
  const feed = sortFeed(anns);
  const visible = feed.filter((a) => canSee(me, a));
  const hidden = feed.filter((a) => !canSee(me, a));
  const unreadOf = (list: Ann[], id: PersonId) =>
    list.filter(
      (a) =>
        canSee(member(id), a) && a.authorId !== id && !a.readBy.includes(id),
    );
  const unread = unreadOf(feed, who);
  const latest = visible.find((a) => !a.readBy.includes(who));
  const roleName = (id: PersonId) => t(ROLE_KEY[member(id).role]);

  const markRead = (a: Ann, via: "card" | "banner") => {
    if (a.readBy.includes(who))
      return setResult({
        at: a.id,
        tone: "info",
        title: c.again.title,
        why: c.again.why,
      });
    const next = anns.map((x) =>
      x.id === a.id ? { ...x, readBy: [...x.readBy, who] } : x,
    );
    setAnns(next);
    const updated = next.find((x) => x.id === a.id)!;
    const left = unreadOf(sortFeed(next), who).length;
    const { readers, audience } = reachOf(updated);
    const v = { new: t("announcements.new"), n: left, r: readers, a: audience };
    const why = `${fill(left ? c.read.why : c.read.whyZero, v)}${a.pinned ? ` ${c.read.pinned}` : ""}`;
    if (via === "banner")
      return setResult({
        at: "top",
        tone: "ok",
        title: c.banner.title,
        why: `${c.banner.why} ${why}`,
      });
    setResult({ at: a.id, tone: "ok", title: c.read.title, why });
  };

  const switchTo = (id: Reader) => {
    setWho(id);
    const m = member(id);
    const seen = feed.filter((a) => canSee(m, a)).length;
    const extra = fill(c.switched.everyone, {
      locs: m.roster.map(locName).join(", "),
      role: roleName(id),
    });
    setResult({
      at: "top",
      tone: "info",
      title: fill(c.switched.title, { name: m.name }),
      why: fill(c.switched.why, {
        name: m.name.split(" ")[0],
        seen,
        total: feed.length,
        extra,
        n: unreadOf(feed, id).length,
      }),
    });
  };

  const explainHidden = () =>
    setResult({
      at: "hidden",
      tone: "info",
      title: fill(c.hidden.title, { name: first }),
      why: c.hidden.why,
      list: hidden.map((a) => {
        const reason =
          a.locationId && !me.roster.includes(a.locationId)
            ? fill(c.hidden.notLoc, { loc: locName(a.locationId), name: first })
            : fill(c.hidden.notRole, {
                role: a.roleId ? t(ROLE_KEY[a.roleId]) : "",
              });
        return `${quote(say(a.title, language), language)} — ${reason}`;
      }),
    });

  const note = (at: string) =>
    result?.at === at && (
      <Outcome tone={result.tone} title={result.title} why={result.why}>
        {result.list && (
          <ul className="text-caption text-ink-soft list-disc space-y-0.5 pl-4 text-pretty dark:text-slate-300">
            {result.list.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )}
      </Outcome>
    );

  return (
    <div className="space-y-3">
      <Choice
        label={c.who}
        value={who}
        onChange={switchTo}
        options={READERS.map((id) => ({ value: id, label: member(id).name }))}
      />
      <p className="text-caption text-ink-soft dark:text-slate-400">
        {fill(c.whoHint, {
          locs: me.roster.map(locName).join(", "),
          role: roleName(who),
        })}
      </p>
      {note("top")}

      <div className="grid gap-3 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* THE APP: menu badge, Dashboard banner, the feed */}
        <Panel title={c.app}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-caption text-ink-soft dark:text-slate-400">
              {c.menu}:
            </span>
            <span className="text-meta inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 font-semibold text-emerald-800 dark:text-emerald-200">
              <MegaphoneIcon
                weight="duotone"
                aria-hidden="true"
                className="size-4"
              />
              {t("nav.announcements")}
              {unread.length > 0 && (
                <span className="text-caption min-w-4 rounded-full bg-emerald-500 px-1 text-center leading-4 font-bold text-white tabular-nums">
                  {unread.length}
                </span>
              )}
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-caption text-ink-soft dark:text-slate-400">
              {c.dashboard}:
            </p>
            {latest ? (
              <button
                type="button"
                onClick={() => markRead(latest, "banner")}
                className={`flex w-full items-start gap-2.5 rounded-xl bg-amber-500/10 p-2.5 text-left ring-1 ring-amber-500/25 hover:bg-amber-500/15 ${FOCUS}`}
              >
                <MegaphoneIcon
                  weight="fill"
                  aria-hidden="true"
                  className="mt-0.5 size-4.5 shrink-0 text-amber-500"
                />
                <span className="min-w-0">
                  <span className="text-meta text-ink block truncate font-semibold dark:text-white">
                    {say(latest.title, language)}
                  </span>
                  <span className="text-caption text-ink-soft block truncate dark:text-slate-400">
                    {say(latest.body, language)}
                  </span>
                </span>
              </button>
            ) : (
              <p className="bg-ink/4 text-caption text-ink-soft rounded-xl px-2.5 py-2 dark:bg-white/4 dark:text-slate-400">
                {c.allRead}
              </p>
            )}
          </div>

          <div className="border-ink/5 space-y-2 border-t pt-2.5 dark:border-white/6">
            <p className="text-meta text-ink font-semibold dark:text-white">
              {fill(c.feedOf, { name: first })}
            </p>
            <ul className="space-y-2">
              {visible.map((a) => (
                <li key={a.id} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => markRead(a, "card")}
                    className={`ring-ink/5 block w-full rounded-xl bg-white/70 p-3 text-left ring-1 transition-colors hover:bg-white dark:bg-white/5 dark:ring-white/6 dark:hover:bg-white/8 ${FOCUS}`}
                  >
                    <AnnouncementBody a={a} isNew={!a.readBy.includes(who)} />
                  </button>
                  {note(a.id)}
                </li>
              ))}
            </ul>
            {hidden.length > 0 && (
              <button
                type="button"
                onClick={explainHidden}
                className={`text-caption inline-flex min-h-9 items-center rounded-lg px-2 text-left font-semibold text-emerald-700 underline decoration-dotted underline-offset-2 hover:bg-emerald-500/10 dark:text-emerald-300 ${FOCUS}`}
              >
                {fill(c.hiddenBtn, { name: first, n: hidden.length })}
              </button>
            )}
            {note("hidden")}
          </div>
        </Panel>

        {/* THE POSTER'S SIDE: read receipts */}
        <Panel title={c.poster}>
          <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
            {c.posterHint}
          </p>
          <ul className="space-y-1.5">
            {feed.map((a) => (
              <li
                key={a.id}
                className="ring-ink/5 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 dark:bg-white/5 dark:ring-white/6"
              >
                <p className="text-caption text-ink font-semibold text-pretty break-words dark:text-white">
                  {say(a.title, language)}
                </p>
                <ReachToggle a={a} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
