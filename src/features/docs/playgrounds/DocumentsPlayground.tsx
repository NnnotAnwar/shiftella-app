import { useEffect, useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  EyeSlashIcon,
  FileImageIcon,
  FilePdfIcon,
  FolderOpenIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { Language } from "@shared/i18n/translations";
import type { PermissionMap, User } from "@shared/types";
import { usePreferences } from "@shared/preferences/PreferencesContext";
import { can, outranks } from "@shared/auth/permissions";
import { formatDayNumeric } from "@shared/utils/date";
import {
  DOC_TYPES,
  EXPIRING_TYPES,
  daysUntil,
  docMime,
  docTypeKey,
  expiryState,
  nameFromFile,
  validateDocFile,
  type DocType,
  type ExpiryState,
} from "@features/documents/documentTypes";
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from "./kit";

/**
 * --- PLAYGROUND: employee documents (article documents) ---
 * Eva's Profile → Documents as the app draws it, seen by four people: Eva
 * herself, Jakub (Admin above her), Klára (Manager: Team view only) and Tomáš
 * (a colleague at her level). The app's own rules decide everything:
 *   • who sees / adds / deletes — can() + outranks() exactly as MemberDocuments.tsx
 *     (the mirror of can_access_member_documents, migration 20261125160000);
 *   • file checks, default name, expiry chip — documentTypes.ts;
 *   • the expiry reminders — document_reminder_stage + send_document_expiry_reminders
 *     (same migration), copied below: around 07:00 each morning, at ≤ 30, ≤ 7 and
 *     0 days (catching up to 3 days late), to the member and everyone with Team
 *     "change" above them.
 * No real files: picking one offers sample files, download only explains.
 * Deleting is one tap with Undo (5 s, like DOC_UNDO_MS) before it's really gone.
 * "Today" is fixed: Sunday 20 Dec 2026, noon.
 */

const TODAY = "2026-12-20";
/** The next morning run (07:xx Prague): today's has passed at noon. */
const FIRST_RUN = "2026-12-21";
/** = DOC_UNDO_MS in pendingDeletes.ts (not imported: that module talks to the server). */
const UNDO_MS = 5000;

type ViewerId = "eva" | "jakub" | "klara" | "tomas";
type Level = "Employee" | "Manager" | "Admin";

/** Preset permissions on the Team area (_seed_org_roles): Admin all, Manager view, Employee none. */
const TEAM_GRANTS: Record<Level, PermissionMap> = {
  Admin: { members: { read: true, write: true, delete: true } },
  Manager: { members: { read: true, write: false, delete: false } },
  Employee: {},
};
const RANK: Record<Level, number> = { Employee: 0, Manager: 20, Admin: 30 };

const PEOPLE: { id: ViewerId; name: string; level: Level }[] = [
  { id: "eva", name: "Eva Dvořáková", level: "Employee" },
  { id: "jakub", name: "Jakub Marek", level: "Admin" },
  { id: "klara", name: "Klára Horáková", level: "Manager" },
  { id: "tomas", name: "Tomáš Král", level: "Employee" },
];

/** A person shaped for can() / outranks(). */
function asUser(
  id: ViewerId,
): Pick<User, "id" | "role" | "org_role" | "permissions"> {
  const p = PEOPLE.find((x) => x.id === id)!;
  const rank = RANK[p.level];
  return {
    id,
    role: { name: p.level, is_admin: rank >= 30, rank },
    org_role: {
      id: `role-${p.level}`,
      name: p.level,
      color: "#10b981",
      base_role: p.level,
      preset_key: p.level.toLowerCase(),
      sort: rank,
    },
    permissions: TEAM_GRANTS[p.level],
  };
}
const EVA = asUser("eva");

type Text = string | Record<Language, string>;
interface Doc {
  id: string;
  type: DocType;
  /** null = the type's own name (the app then hides the type line). */
  name: Text | null;
  mime: string;
  size: number;
  validUntil: string | null;
  uploadedBy: ViewerId;
}

const KB = 1024;
const MB = 1024 * 1024;

// Eva's documents, newest first (the list order).
const INITIAL: Doc[] = [
  {
    id: "d-food",
    type: "food_card",
    name: null,
    mime: "image/jpeg",
    size: 1.1 * MB,
    validUntil: "2027-09-30",
    uploadedBy: "eva",
  },
  {
    id: "d-health",
    type: "health_card",
    name: null,
    mime: "image/jpeg",
    size: 1.4 * MB,
    validUntil: "2027-01-08",
    uploadedBy: "eva",
  },
  {
    id: "d-bozp",
    type: "safety_training",
    name: {
      cs: "Školení BOZP 2025",
      en: "Safety training 2025",
      sk: "Školenie BOZP 2025",
      uk: "Навчання з охорони праці 2025",
    },
    mime: "application/pdf",
    size: 380 * KB,
    validUntil: "2026-12-12",
    uploadedBy: "jakub",
  },
  {
    id: "d-contract",
    type: "contract",
    name: {
      cs: "Pracovní smlouva 2026",
      en: "Employment contract 2026",
      sk: "Pracovná zmluva 2026",
      uk: "Трудовий договір 2026",
    },
    mime: "application/pdf",
    size: 320 * KB,
    validUntil: null,
    uploadedBy: "jakub",
  },
];

interface SampleFile {
  name: string;
  type: string;
  size: number;
}
const FILES: SampleFile[] = [
  { name: "zdravotni_prukaz_2027.jpg", type: "image/jpeg", size: 1.8 * MB },
  { name: "dohoda_DPP_2027.pdf", type: "application/pdf", size: 240 * KB },
  { name: "skoleni_BOZP.heic", type: "", size: 2.3 * MB }, // browsers leave HEIC's type empty; docMime() fills it in
  {
    name: "vyplatni_paska.docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    size: 80 * KB,
  },
  { name: "sken_smlouvy.pdf", type: "application/pdf", size: 14.6 * MB },
];

const DATES = [
  "",
  "2026-12-18",
  "2026-12-20",
  "2026-12-27",
  "2027-01-15",
  "2027-12-31",
];

/** Mirror of public.document_reminder_stage (20261125160000). */
function reminderStage(days: number): 30 | 7 | 0 | null {
  if (days > 30 || days < -3) return null;
  if (days <= 0) return 0;
  if (days <= 7) return 7;
  return 30;
}

const nextDay = (day: string) => {
  const d = new Date(
    Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + 1),
  );
  return d.toISOString().slice(0, 10);
};

/** The mornings send_document_expiry_reminders() writes a reminder for a new document (each stage once). */
function reminderPlan(validUntil: string): { day: string; left: number }[] {
  const sent: number[] = [];
  const out: { day: string; left: number }[] = [];
  for (
    let day = FIRST_RUN;
    daysUntil(validUntil, day) >= -3;
    day = nextDay(day)
  ) {
    const left = daysUntil(validUntil, day);
    const stage = reminderStage(left);
    if (stage === null || sent.some((s) => s <= stage)) continue;
    sent.push(stage);
    out.push({ day, left });
  }
  return out;
}

const CHIP: Record<ExpiryState, string> = {
  ok: "bg-ink/5 text-ink-soft dark:bg-white/10 dark:text-slate-300",
  soon: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  today: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  expired: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

function fmtSize(bytes: number): string {
  return bytes >= MB
    ? `${(bytes / MB).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / KB))} kB`;
}

interface Copy {
  viewer: string;
  self: string;
  colleague: string;
  profile: string;
  pickFile: string;
  noSection: string;
  legend: string;
  previewChip: string;
  view: Record<ViewerId, { title: string; why: string }>;
  fileOk: string;
  allowed: string;
  uploaded: {
    none: string;
    soon: string;
    reminders: string;
    noReminders: string;
    left: string;
    today: string;
    late: string;
  };
  download: { title: string; why: string };
  deleted: { title: string; why: string };
  undone: { title: string; why: string };
  gone: { title: string; why: string };
}

const COPY: Record<Language, Copy> = {
  cs: {
    viewer: "Kdo se dívá na Evin profil?",
    self: "Eva sama",
    colleague: "kolega",
    profile: "Eva Dvořáková · Profil",
    pickFile: "Vyberte soubor (ukázkový — nic se nenahrává)",
    noSection: "Sekce Dokumenty se tomuto člověku vůbec nezobrazí.",
    legend:
      "Žlutě 30 dní před koncem platnosti, červeně po ní. Dnes je 20. 12. 2026.",
    previewChip: "Štítek v seznamu:",
    view: {
      eva: {
        title: "Eva na svém profilu",
        why: "Vidí všechny své dokumenty a může přidávat nové. Smazat může jen ty, které nahrála sama — u dokumentů od Jakuba koš chybí.",
      },
      jakub: {
        title: "Jakub Evu vede",
        why: "Jako Admin nad Evou má v Týmu právo zobrazit, měnit i mazat, takže dokumenty vidí, přidává a maže — i ty, které nahrála Eva.",
      },
      klara: {
        title: "Klára je jen vidí",
        why: "Je nad Evou, ale její role Manažer má v Týmu jen zobrazení. Dokumenty otevře, přidat ani smazat je nemůže.",
      },
      tomas: {
        title: "Tomáš nevidí nic",
        why: "Je na stejné úrovni jako Eva a nevede ji, takže se mu sekce Dokumenty vůbec neukáže. Ani databáze by mu je nevydala.",
      },
    },
    fileOk: "Soubor je v pořádku — doplňte údaje a nahrajte.",
    allowed: "Povolené jsou PDF a fotky (JPG, PNG, WebP, HEIC) do 10 MB.",
    uploaded: {
      none: "Bez data platnosti, takže žádný štítek ani připomínky.",
      soon: "Platnost končí do 30 dní, proto je štítek žlutý.",
      reminders:
        "Připomínky dostanou {names} (upozornění, push a Telegram), vždy kolem 7:00 ráno:",
      noReminders:
        "Platnost skončila před víc než 3 dny, takže připomínka už nepřijde — jen červený štítek.",
      left: "{date} (zbývá {n} d.)",
      today: "{date} (končí ten den)",
      late: "{date} (dodatečně, {n} d. po konci)",
    },
    download: {
      title: "Stažení",
      why: "V aplikaci se soubor otevře přes soukromý odkaz platný jednu minutu. Tady jde o ukázkové soubory, takže se nic neotevře.",
    },
    deleted: {
      title: "Dokument smazán",
      why: "Hned zmizel ze seznamu, ale opravdu se smaže až za 5 sekund — do té doby ho Zpět vrátí.",
    },
    undone: {
      title: "Vráceno",
      why: "Zpět stisknuto včas — nic se nesmazalo.",
    },
    gone: {
      title: "Smazáno nadobro",
      why: "Uplynulo 5 sekund: soubor i záznam jsou pryč a v Aktivitě zůstal jen zápis, že byl smazán.",
    },
  },
  en: {
    viewer: "Who’s looking at Eva’s profile?",
    self: "Eva herself",
    colleague: "colleague",
    profile: "Eva Dvořáková · Profile",
    pickFile: "Pick a file (a sample — nothing is uploaded)",
    noSection: "The Documents section isn’t shown to this person at all.",
    legend: "Amber 30 days before expiry, red after it. Today is 20 Dec 2026.",
    previewChip: "Chip in the list:",
    view: {
      eva: {
        title: "Eva on her own profile",
        why: "She sees all her documents and can add new ones. She can delete only the ones she uploaded herself — the bin is missing on Jakub’s.",
      },
      jakub: {
        title: "Jakub manages Eva",
        why: "As an Admin above Eva he holds Team view, change and delete, so he sees, adds and deletes her documents — also the ones Eva uploaded.",
      },
      klara: {
        title: "Klára can only look",
        why: "She’s above Eva, but her Manager role has only Team view. She can open the documents, not add or delete them.",
      },
      tomas: {
        title: "Tomáš sees nothing",
        why: "He’s at Eva’s level and doesn’t manage her, so the Documents section doesn’t show at all. The database wouldn’t hand them over either.",
      },
    },
    fileOk: "The file is fine — fill in the details and upload.",
    allowed: "Allowed: PDF and photos (JPG, PNG, WebP, HEIC) up to 10 MB.",
    uploaded: {
      none: "No expiry date, so no chip and no reminders.",
      soon: "It expires within 30 days, so the chip is amber.",
      reminders:
        "Reminders go to {names} (bell, push and Telegram), each around 7:00 in the morning:",
      noReminders:
        "It expired more than 3 days ago, so no reminder comes any more — only the red chip.",
      left: "{date} ({n} days left)",
      today: "{date} (the day it expires)",
      late: "{date} (catch-up, {n} days after)",
    },
    download: {
      title: "Download",
      why: "In the app the file opens through a private link that works for one minute. These are sample files, so nothing opens here.",
    },
    deleted: {
      title: "Document deleted",
      why: "It left the list at once, but it’s really deleted only after 5 seconds — until then Undo brings it back.",
    },
    undone: { title: "Restored", why: "Undo in time — nothing was deleted." },
    gone: {
      title: "Deleted for good",
      why: "5 seconds passed: the file and its record are gone; the Activity log keeps only a note that it was deleted.",
    },
  },
  sk: {
    viewer: "Kto sa pozerá na Evin profil?",
    self: "Eva sama",
    colleague: "kolega",
    profile: "Eva Dvořáková · Profil",
    pickFile: "Vyberte súbor (ukážkový — nič sa nenahráva)",
    noSection: "Sekcia Dokumenty sa tomuto človeku vôbec nezobrazí.",
    legend:
      "Žlto 30 dní pred koncom platnosti, červeno po ňom. Dnes je 20. 12. 2026.",
    previewChip: "Štítok v zozname:",
    view: {
      eva: {
        title: "Eva na svojom profile",
        why: "Vidí všetky svoje dokumenty a môže pridávať nové. Zmazať môže len tie, ktoré nahrala sama — pri dokumentoch od Jakuba kôš chýba.",
      },
      jakub: {
        title: "Jakub Evu vedie",
        why: "Ako Admin nad Evou má v Tíme právo zobraziť, meniť aj mazať, takže dokumenty vidí, pridáva a maže — aj tie, ktoré nahrala Eva.",
      },
      klara: {
        title: "Klára ich len vidí",
        why: "Je nad Evou, ale jej rola Manažér má v Tíme len zobrazenie. Dokumenty otvorí, pridať ani zmazať ich nemôže.",
      },
      tomas: {
        title: "Tomáš nevidí nič",
        why: "Je na rovnakej úrovni ako Eva a nevedie ju, takže sa mu sekcia Dokumenty vôbec neukáže. Ani databáza by mu ich nevydala.",
      },
    },
    fileOk: "Súbor je v poriadku — doplňte údaje a nahrajte.",
    allowed: "Povolené sú PDF a fotky (JPG, PNG, WebP, HEIC) do 10 MB.",
    uploaded: {
      none: "Bez dátumu platnosti, takže žiadny štítok ani pripomienky.",
      soon: "Platnosť končí do 30 dní, preto je štítok žltý.",
      reminders:
        "Pripomienky dostanú {names} (upozornenie, push a Telegram), vždy okolo 7:00 ráno:",
      noReminders:
        "Platnosť skončila pred viac ako 3 dňami, takže pripomienka už nepríde — len červený štítok.",
      left: "{date} (zostáva {n} d.)",
      today: "{date} (končí v ten deň)",
      late: "{date} (dodatočne, {n} d. po konci)",
    },
    download: {
      title: "Stiahnutie",
      why: "V aplikácii sa súbor otvorí cez súkromný odkaz platný jednu minútu. Tu ide o ukážkové súbory, takže sa nič neotvorí.",
    },
    deleted: {
      title: "Dokument zmazaný",
      why: "Hneď zmizol zo zoznamu, ale naozaj sa zmaže až o 5 sekúnd — dovtedy ho Späť vráti.",
    },
    undone: { title: "Vrátené", why: "Späť stlačené včas — nič sa nezmazalo." },
    gone: {
      title: "Zmazané natrvalo",
      why: "Uplynulo 5 sekúnd: súbor aj záznam sú preč a v Aktivite zostal len zápis, že bol zmazaný.",
    },
  },
  uk: {
    viewer: "Хто дивиться профіль Eva?",
    self: "сама Eva",
    colleague: "колега",
    profile: "Eva Dvořáková · Профіль",
    pickFile: "Виберіть файл (зразок — нічого не завантажується)",
    noSection: "Розділ «Документи» цій людині взагалі не показується.",
    legend:
      "Жовтий — за 30 днів до кінця терміну, червоний — після нього. Сьогодні 20.12.2026.",
    previewChip: "Позначка в списку:",
    view: {
      eva: {
        title: "Eva у своєму профілі",
        why: "Вона бачить усі свої документи й може додавати нові. Видалити може лише ті, що завантажила сама, — біля документів від Jakub кошика немає.",
      },
      jakub: {
        title: "Jakub керує Eva",
        why: "Як Адмін над Eva він має в Команді право переглядати, змінювати й видаляти, тож бачить, додає й видаляє її документи — і ті, що завантажила Eva.",
      },
      klara: {
        title: "Klára може лише дивитися",
        why: "Вона вище за Eva, але її роль Менеджер має в Команді лише перегляд. Документи відкриє, а додати чи видалити не може.",
      },
      tomas: {
        title: "Tomáš не бачить нічого",
        why: "Він на тому ж рівні, що й Eva, і не керує нею, тож розділ «Документи» йому взагалі не показується. База даних їх теж не видала б.",
      },
    },
    fileOk: "Файл підходить — заповніть дані й завантажте.",
    allowed: "Можна PDF і фото (JPG, PNG, WebP, HEIC) до 10 МБ.",
    uploaded: {
      none: "Без терміну дії, тож ні позначки, ні нагадувань.",
      soon: "Термін спливає протягом 30 днів, тому позначка жовта.",
      reminders:
        "Нагадування отримають {names} (дзвіночок, push і Telegram), щоразу близько 7:00 ранку:",
      noReminders:
        "Термін сплив понад 3 дні тому, тож нагадування вже не прийде — лише червона позначка.",
      left: "{date} (лишилося {n} дн.)",
      today: "{date} (у день закінчення)",
      late: "{date} (із запізненням, {n} дн. після)",
    },
    download: {
      title: "Завантаження",
      why: "У застосунку файл відкривається через приватне посилання, що діє одну хвилину. Тут файли зразкові, тож нічого не відкриється.",
    },
    deleted: {
      title: "Документ видалено",
      why: "Він одразу зник зі списку, але насправді видаляється лише через 5 секунд — доти його поверне «Скасувати».",
    },
    undone: {
      title: "Повернуто",
      why: "Скасовано вчасно — нічого не видалено.",
    },
    gone: {
      title: "Видалено остаточно",
      why: "Минуло 5 секунд: файл і запис зникли, а в журналі дій лишився тільки запис про видалення.",
    },
  },
};

const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

interface Draft {
  file: SampleFile;
  type: DocType;
  name: string;
  validUntil: string;
}

export default function DocumentsPlayground() {
  const { language, t } = usePreferences();
  const c = COPY[language];
  const [viewer, setViewer] = useState<ViewerId>("eva");
  const [docs, setDocs] = useState<Doc[]>(INITIAL);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const [result, setResult] = useState<{
    tone: Tone;
    title: string;
    why: string;
    list?: string[];
  } | null>(null);

  // The real delete runs once the Undo window has passed (pendingDeletes.commit).
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => {
      setDocs((list) => list.filter((d) => d.id !== pending));
      setPending(null);
      setResult({ tone: "info", title: c.gone.title, why: c.gone.why });
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [pending, c]);

  // MemberDocuments.tsx, with Eva as the member.
  const me = asUser(viewer);
  const isSelf = viewer === "eva";
  const manages = !isSelf && outranks(me, EVA);
  const canView = isSelf || (manages && can(me, "members.view"));
  const canUpload = isSelf || (manages && can(me, "members.manage"));
  const canDelete = (d: Doc) =>
    isSelf ? d.uploadedBy === viewer : manages && can(me, "members.delete");
  // Who gets expiry reminders: Eva + Team "change" above her.
  const notified = PEOPLE.filter(
    (p) =>
      p.id === "eva" ||
      (outranks(asUser(p.id), EVA) && can(asUser(p.id), "members.manage")),
  );

  const list = docs.filter((d) => d.id !== pending);
  const nameOf = (d: Doc) =>
    d.name === null
      ? t(docTypeKey(d.type))
      : typeof d.name === "string"
        ? d.name
        : d.name[language];

  const chipText = (validUntil: string | null) => {
    const state = expiryState(validUntil, TODAY);
    if (!state || !validUntil) return null;
    const date = formatDayNumeric(validUntil);
    const text =
      state === "expired"
        ? t("docs.chip.expired", { date })
        : state === "today"
          ? t("docs.chip.today")
          : t("docs.chip.valid", { date });
    return (
      <span
        data-state={state}
        className={`text-caption inline-flex items-center rounded-full px-1.5 py-0.5 font-medium tabular-nums ${CHIP[state]}`}
      >
        {text}
      </span>
    );
  };

  const switchTo = (id: ViewerId) => {
    setViewer(id);
    setPicking(false);
    setDraft(null);
    setResult({
      tone: id === "tomas" ? "warn" : "info",
      title: c.view[id].title,
      why: c.view[id].why,
    });
  };

  const pick = (f: SampleFile) => {
    setPicking(false);
    const problem = validateDocFile(f);
    if (problem)
      return setResult({ tone: "error", title: t(problem), why: c.allowed });
    setDraft({
      file: f,
      type: "contract",
      name: nameFromFile(f.name),
      validUntil: "",
    });
    setResult({ tone: "info", title: c.fileOk, why: "" });
  };

  const upload = () => {
    if (!draft || !draft.name.trim()) return;
    const doc: Doc = {
      id: `new-${seq}`,
      type: draft.type,
      name: draft.name.trim(),
      mime: docMime(draft.file),
      size: draft.file.size,
      validUntil: draft.validUntil || null,
      uploadedBy: viewer,
    };
    setSeq((n) => n + 1);
    setDocs((ds) => [doc, ...ds]);
    setDraft(null);
    const why: string[] = [];
    let items: string[] | undefined;
    if (!doc.validUntil) {
      why.push(c.uploaded.none);
    } else {
      if (expiryState(doc.validUntil, TODAY) === "soon")
        why.push(c.uploaded.soon);
      const plan = reminderPlan(doc.validUntil);
      if (plan.length === 0) {
        why.push(c.uploaded.noReminders);
      } else {
        why.push(
          fill(c.uploaded.reminders, {
            names: notified.map((p) => p.name).join(", "),
          }),
        );
        items = plan.map(({ day, left }) => {
          const date = formatDayNumeric(day);
          return left > 0
            ? fill(c.uploaded.left, { date, n: left })
            : left === 0
              ? fill(c.uploaded.today, { date })
              : fill(c.uploaded.late, { date, n: -left });
        });
      }
    }
    setResult({
      tone: "ok",
      title: t("docs.uploaded"),
      why: why.join(" "),
      list: items,
    });
  };

  const remove = (d: Doc) => {
    // A second delete inside the window commits the first one at once.
    if (pending) setDocs((ds) => ds.filter((x) => x.id !== pending));
    setPending(d.id);
    setResult({ tone: "warn", title: c.deleted.title, why: c.deleted.why });
  };

  const undo = () => {
    setPending(null);
    setResult({ tone: "ok", title: c.undone.title, why: c.undone.why });
  };

  const select =
    "h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white";
  const iconBtn = `grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/5 dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`;

  return (
    <div className="space-y-3">
      <Choice
        label={c.viewer}
        value={viewer}
        onChange={switchTo}
        options={PEOPLE.map((p) => ({
          value: p.id,
          label:
            p.id === "eva"
              ? c.self
              : `${p.name} · ${p.id === "tomas" ? c.colleague : t(`roles.levelName.${p.level}`)}`,
        }))}
      />

      <Panel title={c.profile}>
        {!canView ? (
          <p className="border-ink/15 text-caption text-ink-soft flex items-start gap-2 rounded-xl border border-dashed px-3 py-3 text-pretty dark:border-white/15 dark:text-slate-400">
            <EyeSlashIcon
              weight="bold"
              aria-hidden="true"
              className="mt-px size-4 shrink-0"
            />
            {c.noSection}
          </p>
        ) : (
          <section
            aria-label={t("docs.title")}
            className="ring-ink/5 overflow-hidden rounded-xl bg-white/70 ring-1 dark:bg-white/5 dark:ring-white/6"
          >
            <div className="flex items-center gap-2 px-3 py-2">
              <FolderOpenIcon
                weight="bold"
                aria-hidden="true"
                className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              />
              <p className="text-meta text-ink min-w-0 flex-1 font-semibold dark:text-white">
                {t("docs.title")}
                {list.length > 0 && (
                  <span className="text-caption text-ink-soft ml-1.5 font-normal dark:text-slate-400">
                    {list.length}
                  </span>
                )}
              </p>
              {canUpload && !draft && (
                <Action
                  quiet
                  icon={PlusIcon}
                  onClick={() => setPicking((p) => !p)}
                >
                  {t("docs.add")}
                </Action>
              )}
            </div>

            {picking && (
              <div className="border-ink/5 space-y-1.5 border-t px-3 py-2.5 dark:border-white/6">
                <p className="text-caption text-ink font-semibold dark:text-white">
                  {c.pickFile}
                </p>
                <ul className="space-y-1">
                  {FILES.map((f) => (
                    <li key={f.name}>
                      <button
                        type="button"
                        onClick={() => pick(f)}
                        className={`text-caption flex min-h-9 w-full flex-wrap items-center gap-x-2 rounded-lg px-2 py-1 text-left hover:bg-emerald-500/10 ${FOCUS}`}
                      >
                        <span className="text-ink font-mono break-all dark:text-white">
                          {f.name}
                        </span>
                        <span className="text-ink-soft tabular-nums dark:text-slate-400">
                          {fmtSize(f.size)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {draft && (
              <form
                className="border-ink/5 space-y-2 border-t px-3 py-2.5 dark:border-white/6"
                onSubmit={(e) => {
                  e.preventDefault();
                  upload();
                }}
              >
                <p className="text-caption text-ink-soft break-all dark:text-slate-400">
                  {draft.file.name} · {fmtSize(draft.file.size)}
                </p>
                <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
                  <select
                    aria-label={t("docs.type")}
                    value={draft.type}
                    onChange={(e) =>
                      setDraft({ ...draft, type: e.target.value as DocType })
                    }
                    className={select}
                  >
                    {DOC_TYPES.map((d) => (
                      <option key={d} value={d}>
                        {t(docTypeKey(d))}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={t("docs.name")}
                    placeholder={t("docs.name")}
                    value={draft.name}
                    maxLength={120}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                    className={`${select} placeholder:text-ink-soft/70`}
                  />
                </div>
                <Choice
                  label={`${t("docs.validUntil")}${EXPIRING_TYPES.includes(draft.type) ? "" : ` (${t("docs.optional")})`}`}
                  value={draft.validUntil}
                  onChange={(v) => setDraft({ ...draft, validUntil: v })}
                  options={DATES.map((d) => ({
                    value: d,
                    label: d ? formatDayNumeric(d) : t("docs.noExpiry"),
                  }))}
                />
                {draft.validUntil && (
                  <p className="text-caption text-ink-soft flex flex-wrap items-center gap-1.5 dark:text-slate-400">
                    {c.previewChip} {chipText(draft.validUntil)}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Action quiet onClick={() => setDraft(null)}>
                    {t("common.cancel")}
                  </Action>
                  <Action onClick={upload} disabled={!draft.name.trim()}>
                    {t("docs.upload")}
                  </Action>
                </div>
              </form>
            )}

            {list.length === 0 ? (
              !draft && (
                <p className="text-caption text-ink-soft px-3 pb-3 text-pretty dark:text-slate-400">
                  {t(canUpload ? "docs.emptyHint" : "docs.empty")}
                </p>
              )
            ) : (
              <ul className="divide-ink/5 border-ink/5 divide-y border-t dark:divide-white/6 dark:border-white/6">
                {list.map((d) => {
                  const DocIcon = d.mime.includes("pdf")
                    ? FilePdfIcon
                    : FileImageIcon;
                  const name = nameOf(d);
                  const typeLabel = t(docTypeKey(d.type));
                  return (
                    <li
                      key={d.id}
                      className="flex items-center gap-2 py-1.5 pr-1 pl-3"
                    >
                      <DocIcon
                        weight="duotone"
                        aria-hidden="true"
                        className="text-ink-soft size-5 shrink-0 dark:text-slate-400"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-meta text-ink font-medium break-words dark:text-white">
                          {name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          {/* The type, unless the name already says it. */}
                          {typeLabel.toLowerCase() !==
                            name.trim().toLowerCase() && (
                            <span className="text-caption text-ink-soft dark:text-slate-400">
                              {typeLabel}
                            </span>
                          )}
                          {chipText(d.validUntil)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setResult({
                            tone: "info",
                            title: c.download.title,
                            why: c.download.why,
                          })
                        }
                        aria-label={t("docs.download")}
                        title={t("docs.download")}
                        className={iconBtn}
                      >
                        <DownloadSimpleIcon weight="bold" className="size-4" />
                      </button>
                      {canDelete(d) && (
                        <button
                          type="button"
                          onClick={() => remove(d)}
                          aria-label={t("common.delete")}
                          title={t("common.delete")}
                          className={`${iconBtn} hover:text-rose-600`}
                        >
                          <TrashIcon weight="bold" className="size-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {pending && (
          <div className="bg-ink/85 text-meta flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-white dark:bg-white/12">
            <span>{t("docs.deleted")}</span>
            <button
              type="button"
              onClick={undo}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-emerald-300 hover:bg-white/10 ${FOCUS}`}
            >
              <ArrowCounterClockwiseIcon
                weight="bold"
                aria-hidden="true"
                className="size-4"
              />
              {t("common.undo")}
            </button>
          </div>
        )}

        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
          {c.legend}
        </p>

        {result && (
          <Outcome
            tone={result.tone}
            title={result.title}
            why={result.why || undefined}
          >
            {result.list && (
              <ul className="text-caption text-ink-soft list-disc space-y-0.5 pl-4 tabular-nums dark:text-slate-300">
                {result.list.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </Outcome>
        )}
      </Panel>
    </div>
  );
}
