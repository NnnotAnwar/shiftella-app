import { useRef, useState } from "react";
import {
  BellSimpleIcon,
  MapPinIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  PushPinIcon,
  TrashIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import type { Language } from "@shared/i18n/translations";
import { usePreferences } from "@shared/preferences/PreferencesContext";
import { LOCATIONS, locName, type LocId } from "./attendanceKit";
import {
  AnnouncementBody,
  ROLES,
  ROLE_KEY,
  ReachToggle,
  SAMPLE,
  TEAM,
  audienceOf,
  fill,
  inAudience,
  member,
  reachOf,
  sortFeed,
  type Ann,
  type Member,
  type PersonId,
  type RoleId,
} from "./announcementKit";
import { Action, FOCUS, Outcome, Panel, type Tone } from "./kit";

/**
 * --- PLAYGROUND: posting an announcement (article post-announcement) ---
 * The Announcements composer as Jakub (Admin, may post): title, text and the
 * audience (location × role, same selects and "Recipients: N" line as the app),
 * a preview of who gets it and how (push / Telegram), then the feed with what a
 * poster can do on a card: the read count with names, edit, pin, delete.
 * Audience, reach and notification rules come from ./announcementKit (mirrors
 * of the SQL). Nothing is sent; tapping an unread name pretends they opened it.
 */

interface Copy {
  me: string;
  compose: string;
  editing: string;
  feed: string;
  whoGets: string;
  author: string;
  notLoc: string;
  notRole: string;
  push: string;
  telegram: string;
  appOnly: string;
  pickHint: string;
  posted: {
    title: string;
    titleNobody: string;
    why: string;
    whyNobody: string;
    left: string;
    channel: Record<"both" | "push" | "tg" | "app", string>;
  };
  saved: { title: string; why: string };
  pinned: { on: string; off: string; why: string; whyOff: string };
  deleted: { title: string; why: string };
  opened: { title: string; why: string; all: string };
}

const COPY: Record<Language, Copy> = {
  cs: {
    me: "Jste Jakub Marek (Admin). Formulář vidí jen role, které smějí oznámení zveřejňovat.",
    compose: "Nové oznámení",
    editing: "Úprava oznámení",
    feed: "Oznámení (pohled autora)",
    whoGets: "Komu přijde",
    author: "vy — autor upozornění nedostává",
    notLoc: "nepracuje na místě {loc}",
    notRole: "má roli {role}",
    push: "push",
    telegram: "Telegram",
    appOnly: "jen v aplikaci (push vypnutý)",
    pickHint: "Klepnutím na jméno předstíráte, že si to dotyčný otevřel.",
    posted: {
      title: "Zveřejněno · {n}",
      titleNobody: "Zveřejněno, ale nikomu nepřijde",
      why: "Upozornění odešla: {list}.",
      whyNobody:
        "Tomuto místu a roli nikdo neodpovídá. Oznámení uvidí jen ti, kdo smějí zveřejňovat (a vy jako autor).",
      left: "{names} ho neuvidí vůbec — je určené jen vybraným.",
      channel: {
        both: "push + Telegram",
        push: "push",
        tg: "Telegram",
        app: "jen v aplikaci",
      },
    },
    saved: {
      title: "Uloženo",
      why: "Změnu hned vidí všichni příjemci, ale nové upozornění neodejde — to posílá jen nové oznámení. Přečteno teď {r} / {a}.",
    },
    pinned: {
      on: "Připnuto",
      off: "Odepnuto",
      why: "Připnuté oznámení zůstává všem nahoře, i když je starší.",
      whyOff: "Oznámení se vrátilo mezi ostatní podle data.",
    },
    deleted: {
      title: "Smazáno",
      why: "Zmizelo všem i s informací, kdo ho četl. Vrátit to nejde, proto se aplikace nejdřív ptá.",
    },
    opened: {
      title: "{name} si oznámení otevřel(a)",
      why: "Počítadlo ukazuje {r} / {a}. Fajfka = přečteno, kroužek = zatím ne.",
      all: "Přečetli to všichni příjemci.",
    },
  },
  en: {
    me: "You’re Jakub Marek (Admin). Only roles allowed to post announcements see this form.",
    compose: "New announcement",
    editing: "Editing the announcement",
    feed: "Announcements (the author’s view)",
    whoGets: "Who gets it",
    author: "you — the author gets no notification",
    notLoc: "doesn’t work at {loc}",
    notRole: "has the role {role}",
    push: "push",
    telegram: "Telegram",
    appOnly: "in the app only (push off)",
    pickHint: "Tap a name to pretend that person opened it.",
    posted: {
      title: "Posted · {n}",
      titleNobody: "Posted, but nobody gets it",
      why: "Notifications sent: {list}.",
      whyNobody:
        "Nobody matches this location and role. Only people who may post (and you as the author) will see it.",
      left: "{names} won’t see it at all — it’s only for the chosen people.",
      channel: {
        both: "push + Telegram",
        push: "push",
        tg: "Telegram",
        app: "in the app only",
      },
    },
    saved: {
      title: "Saved",
      why: "Recipients see the change at once, but no new notification goes out — only a new post sends one. Read now {r} / {a}.",
    },
    pinned: {
      on: "Pinned",
      off: "Unpinned",
      why: "A pinned announcement stays on top for everyone, even when it’s older.",
      whyOff: "The announcement went back among the others, by date.",
    },
    deleted: {
      title: "Deleted",
      why: "It’s gone for everyone, along with who read it. It can’t be undone, which is why the app asks first.",
    },
    opened: {
      title: "{name} opened the announcement",
      why: "The counter shows {r} / {a}. A tick = read, a circle = not yet.",
      all: "Every recipient has read it.",
    },
  },
  sk: {
    me: "Ste Jakub Marek (Admin). Formulár vidia len roly, ktoré smú oznamy zverejňovať.",
    compose: "Nový oznam",
    editing: "Úprava oznamu",
    feed: "Oznamy (pohľad autora)",
    whoGets: "Komu príde",
    author: "vy — autor upozornenie nedostáva",
    notLoc: "nepracuje na mieste {loc}",
    notRole: "má rolu {role}",
    push: "push",
    telegram: "Telegram",
    appOnly: "len v aplikácii (push vypnutý)",
    pickHint: "Ťuknutím na meno predstierate, že si to dotyčný otvoril.",
    posted: {
      title: "Zverejnené · {n}",
      titleNobody: "Zverejnené, ale nikomu nepríde",
      why: "Upozornenia odišli: {list}.",
      whyNobody:
        "Tomuto miestu a role nikto nezodpovedá. Oznam uvidia len tí, ktorí smú zverejňovať (a vy ako autor).",
      left: "{names} ho neuvidí vôbec — je určený len vybraným.",
      channel: {
        both: "push + Telegram",
        push: "push",
        tg: "Telegram",
        app: "len v aplikácii",
      },
    },
    saved: {
      title: "Uložené",
      why: "Zmenu hneď vidia všetci príjemcovia, ale nové upozornenie neodíde — to posiela len nový oznam. Prečítané teraz {r} / {a}.",
    },
    pinned: {
      on: "Pripnuté",
      off: "Odopnuté",
      why: "Pripnutý oznam zostáva všetkým hore, aj keď je starší.",
      whyOff: "Oznam sa vrátil medzi ostatné podľa dátumu.",
    },
    deleted: {
      title: "Zmazané",
      why: "Zmizol všetkým aj s informáciou, kto ho čítal. Vrátiť sa to nedá, preto sa aplikácia najprv pýta.",
    },
    opened: {
      title: "{name} si oznam otvoril(a)",
      why: "Počítadlo ukazuje {r} / {a}. Fajka = prečítané, krúžok = zatiaľ nie.",
      all: "Prečítali to všetci príjemcovia.",
    },
  },
  uk: {
    me: "Ви — Jakub Marek (Адмін). Цю форму бачать лише ролі, яким можна публікувати оголошення.",
    compose: "Нове оголошення",
    editing: "Редагування оголошення",
    feed: "Оголошення (погляд автора)",
    whoGets: "Кому надійде",
    author: "ви — автор сповіщення не отримує",
    notLoc: "не працює в {loc}",
    notRole: "має роль {role}",
    push: "push",
    telegram: "Telegram",
    appOnly: "лише в застосунку (push вимкнено)",
    pickHint: "Натисніть імʼя, щоб удати, ніби ця людина його відкрила.",
    posted: {
      title: "Опубліковано · {n}",
      titleNobody: "Опубліковано, але нікому не надійде",
      why: "Сповіщення надіслано: {list}.",
      whyNobody:
        "Цій локації та ролі ніхто не відповідає. Оголошення побачать лише ті, кому можна публікувати (і ви як автор).",
      left: "{names} його взагалі не побачить — воно лише для вибраних.",
      channel: {
        both: "push + Telegram",
        push: "push",
        tg: "Telegram",
        app: "лише в застосунку",
      },
    },
    saved: {
      title: "Збережено",
      why: "Одержувачі одразу бачать зміну, але нове сповіщення не надходить — його надсилає лише нове оголошення. Прочитано зараз {r} / {a}.",
    },
    pinned: {
      on: "Закріплено",
      off: "Відкріплено",
      why: "Закріплене оголошення лишається вгорі для всіх, навіть якщо воно старше.",
      whyOff: "Оголошення повернулося до інших, за датою.",
    },
    deleted: {
      title: "Видалено",
      why: "Воно зникло для всіх разом з інформацією, хто його прочитав. Повернути не можна, тому застосунок спершу перепитує.",
    },
    opened: {
      title: "{name} відкрив(ла) оголошення",
      why: "Лічильник показує {r} / {a}. Галочка — прочитано, кружок — ще ні.",
      all: "Усі одержувачі прочитали.",
    },
  },
};

const ME: PersonId = "jakub";
const NOW = "2026-12-20T12:00:00";

const field =
  "w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white";

const channelOf = (m: Member): "both" | "push" | "tg" | "app" =>
  m.push && m.telegram ? "both" : m.push ? "push" : m.telegram ? "tg" : "app";

interface Result {
  /** 'compose', 'feed' or a card id. */
  at: string;
  tone: Tone;
  title: string;
  why: string;
}

export default function PostAnnouncementPlayground() {
  const { language, t } = usePreferences();
  const c = COPY[language];
  const [anns, setAnns] = useState<Ann[]>(() =>
    SAMPLE.filter((a) => ["xmas", "machine", "party"].includes(a.id)),
  );
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loc, setLoc] = useState<LocId | null>(null);
  const [role, setRole] = useState<RoleId | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const others = TEAM.filter((m) => m.id !== ME);
  const size = audienceOf({
    locationId: loc,
    roleId: role,
    authorId: ME,
  }).length;
  const ready = !!title.trim() && !!body.trim();
  const roleName = (r: RoleId) => t(ROLE_KEY[r]);

  const reason = (m: Member) => {
    if (role !== null && m.role !== role)
      return fill(c.notRole, { role: roleName(m.role) });
    return fill(c.notLoc, { loc: loc ? locName(loc) : "" });
  };

  const reset = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setLoc(null);
    setRole(null);
  };

  const submit = () => {
    if (!ready) return;
    if (editingId) {
      const next = anns.map((a) =>
        a.id === editingId
          ? {
              ...a,
              title: title.trim(),
              body: body.trim(),
              locationId: loc,
              roleId: role,
            }
          : a,
      );
      setAnns(next);
      const { readers, audience } = reachOf(
        next.find((a) => a.id === editingId)!,
      );
      setResult({
        at: editingId,
        tone: "ok",
        title: c.saved.title,
        why: fill(c.saved.why, { r: readers, a: audience }),
      });
      return reset();
    }
    const id = `new-${seq}`;
    const minute = String(seq % 60).padStart(2, "0");
    const a: Ann = {
      id,
      title: title.trim(),
      body: body.trim(),
      locationId: loc,
      roleId: role,
      pinned: false,
      createdAt: NOW.replace(":00:00", `:${minute}:00`),
      authorId: ME,
      readBy: [],
    };
    setSeq((n) => n + 1);
    setAnns((list) => [a, ...list]);
    const aud = audienceOf(a);
    const left = others.filter((m) => !aud.includes(m));
    if (aud.length === 0) {
      setResult({
        at: id,
        tone: "warn",
        title: c.posted.titleNobody,
        why: c.posted.whyNobody,
      });
    } else {
      const list = aud
        .map((m) => `${m.name} (${c.posted.channel[channelOf(m)]})`)
        .join(", ");
      const tail = left.length
        ? ` ${fill(c.posted.left, { names: left.map((m) => m.name).join(", ") })}`
        : "";
      setResult({
        at: id,
        tone: "ok",
        title: fill(c.posted.title, {
          n: t("announcements.audienceSize", { n: aud.length }),
        }),
        why: `${fill(c.posted.why, { list })}${tail}`,
      });
    }
    reset();
  };

  const startEdit = (a: Ann) => {
    setEditingId(a.id);
    setTitle(typeof a.title === "string" ? a.title : a.title[language]);
    setBody(typeof a.body === "string" ? a.body : a.body[language]);
    setLoc(a.locationId);
    setRole(a.roleId);
    setConfirmId(null);
    setResult(null);
    titleRef.current?.scrollIntoView?.({
      block: "nearest",
      behavior: "smooth",
    }); // the form, into view on a phone (the app scrolls to the top)
  };

  const togglePin = (a: Ann) => {
    setAnns((list) =>
      list.map((x) => (x.id === a.id ? { ...x, pinned: !x.pinned } : x)),
    );
    setResult({
      at: a.id,
      tone: "ok",
      title: a.pinned ? c.pinned.off : c.pinned.on,
      why: a.pinned ? c.pinned.whyOff : c.pinned.why,
    });
  };

  const remove = (a: Ann) => {
    setAnns((list) => list.filter((x) => x.id !== a.id));
    setConfirmId(null);
    if (editingId === a.id) reset();
    setResult({
      at: "feed",
      tone: "info",
      title: c.deleted.title,
      why: c.deleted.why,
    });
  };

  const open = (a: Ann, who: PersonId) => {
    const next = { ...a, readBy: [...a.readBy, who] };
    setAnns((list) => list.map((x) => (x.id === a.id ? next : x)));
    const { readers, audience } = reachOf(next);
    setResult({
      at: a.id,
      tone: "ok",
      title: fill(c.opened.title, { name: member(who).name }),
      why: `${fill(c.opened.why, { r: readers, a: audience })}${readers === audience ? ` ${c.opened.all}` : ""}`,
    });
  };

  const note = (at: string) =>
    result?.at === at && (
      <Outcome
        tone={result.tone}
        title={result.title}
        why={result.why || undefined}
      />
    );
  const iconBtn = `grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/5 dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`;

  return (
    <div className="grid gap-3 @2xl:grid-cols-2">
      {/* THE COMPOSER */}
      <Panel title={editingId ? c.editing : c.compose}>
        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
          {c.me}
        </p>
        <input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("announcements.titlePlaceholder")}
          aria-label={t("announcements.titlePlaceholder")}
          className={`h-9 ${field}`}
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t("announcements.bodyPlaceholder")}
          aria-label={t("announcements.bodyPlaceholder")}
          rows={3}
          className={`min-h-20 resize-none py-2 ${field}`}
        />
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-36 flex-1 items-center gap-1.5">
            <MapPinIcon
              aria-hidden="true"
              className="text-ink-soft size-4 shrink-0 dark:text-slate-400"
            />
            <select
              value={loc ?? ""}
              onChange={(e) => setLoc((e.target.value || null) as LocId | null)}
              aria-label={t("announcements.audienceLocation")}
              className={`h-9 flex-1 ${field}`}
            >
              <option value="">{t("announcements.allLocations")}</option>
              {LOCATIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-36 flex-1 items-center gap-1.5">
            <UsersThreeIcon
              aria-hidden="true"
              className="text-ink-soft size-4 shrink-0 dark:text-slate-400"
            />
            <select
              value={role ?? ""}
              onChange={(e) =>
                setRole((e.target.value || null) as RoleId | null)
              }
              aria-label={t("announcements.audienceRole")}
              className={`h-9 flex-1 ${field}`}
            >
              <option value="">{t("announcements.allRoles")}</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleName(r)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p
          className="text-caption text-ink-soft text-pretty dark:text-slate-400"
          aria-live="polite"
        >
          {size === 0
            ? t("announcements.audienceNobody")
            : t("announcements.audienceSize", { n: size })}
        </p>

        {/* Who gets it, and how */}
        <div className="bg-ink/4 space-y-1 rounded-lg p-2 dark:bg-white/4">
          <p className="text-caption text-ink font-semibold dark:text-white">
            {c.whoGets}
          </p>
          <ul className="space-y-1">
            {TEAM.map((m) => {
              const isMe = m.id === ME;
              const gets = !isMe && inAudience(m, loc, role);
              return (
                <li
                  key={m.id}
                  className="text-caption flex flex-wrap items-center gap-x-2 gap-y-0.5"
                >
                  <span
                    className={`font-semibold ${gets ? "text-ink dark:text-white" : "text-ink-soft decoration-ink-soft/50 line-through dark:text-slate-500"}`}
                  >
                    {m.name}
                  </span>
                  {isMe ? (
                    <span className="text-ink-soft dark:text-slate-400">
                      {c.author}
                    </span>
                  ) : gets ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      {m.push && (
                        <span className="inline-flex items-center gap-0.5">
                          <BellSimpleIcon
                            weight="fill"
                            aria-hidden="true"
                            className="size-3.5"
                          />
                          {c.push}
                        </span>
                      )}
                      {m.telegram && (
                        <span className="inline-flex items-center gap-0.5">
                          <PaperPlaneTiltIcon
                            weight="fill"
                            aria-hidden="true"
                            className="size-3.5"
                          />
                          {c.telegram}
                        </span>
                      )}
                      {!m.push && !m.telegram && <span>{c.appOnly}</span>}
                    </span>
                  ) : (
                    <span className="text-ink-soft dark:text-slate-400">
                      {reason(m)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {editingId && (
            <Action quiet onClick={reset}>
              {t("common.cancel")}
            </Action>
          )}
          <Action onClick={submit} disabled={!ready}>
            {editingId ? t("common.save") : t("announcements.post")}
          </Action>
        </div>
        {note("compose")}
      </Panel>

      {/* THE FEED, as its author sees it */}
      <Panel title={c.feed}>
        {note("feed")}
        {anns.length === 0 && (
          <p className="text-caption text-ink-soft dark:text-slate-400">
            {t("announcements.empty")}
          </p>
        )}
        <ul className="space-y-2">
          {sortFeed(anns).map((a) => (
            <li key={a.id} className="space-y-2">
              <article
                className={`rounded-xl bg-white/70 p-3 ring-1 dark:bg-white/5 ${editingId === a.id ? "ring-emerald-500/50" : "ring-ink/5 dark:ring-white/6"}`}
              >
                <AnnouncementBody a={a} isNew={false} />
                <div className="mt-1 flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                  <ReachToggle
                    a={a}
                    onPick={(who) => open(a, who)}
                    pickHint={c.pickHint}
                  />
                  {confirmId === a.id ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => remove(a)}
                        className={`text-caption h-9 rounded-lg px-2.5 font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 ${FOCUS}`}
                      >
                        {t("common.delete")}?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className={`text-caption text-ink-soft hover:bg-ink/5 h-9 rounded-lg px-2.5 font-semibold dark:text-slate-400 ${FOCUS}`}
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => startEdit(a)}
                        aria-label={t("common.edit")}
                        title={t("common.edit")}
                        className={`${iconBtn} hover:text-emerald-600`}
                      >
                        <PencilSimpleIcon className="size-4.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(a.id)}
                        aria-label={t("common.delete")}
                        title={t("common.delete")}
                        className={`${iconBtn} hover:text-rose-600`}
                      >
                        <TrashIcon className="size-4.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePin(a)}
                        aria-label={
                          a.pinned
                            ? t("announcements.unpin")
                            : t("announcements.pin")
                        }
                        aria-pressed={a.pinned}
                        title={
                          a.pinned
                            ? t("announcements.unpin")
                            : t("announcements.pin")
                        }
                        className={`${iconBtn} ${a.pinned ? "text-amber-500 dark:text-amber-400" : "hover:text-amber-500"}`}
                      >
                        <PushPinIcon
                          weight={a.pinned ? "fill" : "regular"}
                          className="size-4.5"
                        />
                      </button>
                    </div>
                  )}
                </div>
              </article>
              {note(a.id)}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
