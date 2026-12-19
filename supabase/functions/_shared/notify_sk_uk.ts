// =============================================================================
// SHARED: Slovak + Ukrainian notification copy (push + Telegram)
// -----------------------------------------------------------------------------
// The same events and variables as render() in notify.ts, in sk and uk. Kept
// apart so the cs/en switch there stays untouched. A key that isn't covered
// here returns null and notify.ts falls back (sk → cs, uk → en). Wording
// follows the app's own sk/uk strings (src/shared/i18n/sk.ts, uk.ts).
// No imports from notify.ts (it imports this file).
// =============================================================================

export type ExtraLang = 'sk' | 'uk';

type Vars = Record<string, string | number | undefined>;

/** Slovak plural (same shape as Czech): 1 / 2–4 / else. */
export function skPlural(n: number, one: string, few: string, many: string): string {
    if (n === 1) return one;
    if (n >= 2 && n <= 4) return few;
    return many;
}

/** Ukrainian plural: 1, 21, 31… / 2–4, 22–24… (not 12–14) / else. */
export function ukPlural(n: number, one: string, few: string, many: string): string {
    const m10 = Math.abs(n) % 10;
    const m100 = Math.abs(n) % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
}

const plural = (lang: ExtraLang, n: number, sk: [string, string, string], uk: [string, string, string]) =>
    lang === 'sk' ? skPlural(n, ...sk) : ukPlural(n, ...uk);

const MONTHS: Record<ExtraLang, string[]> = {
    // Accusative after "na" / "на" ("rozpis na január", "графік на січень").
    sk: ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'],
    uk: ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'],
};

export function monthNameExtra(day: string, lang: ExtraLang): string {
    const m = /^\d{4}-(\d{2})/.exec(day);
    const i = m ? Number(m[1]) - 1 : -1;
    return MONTHS[lang][i] ?? '';
}

/** "8:00" (sk) / "08:00" (uk) in Prague. */
export function clockExtra(iso: string, lang: ExtraLang): string {
    try {
        return new Intl.DateTimeFormat(lang === 'sk' ? 'sk-SK' : 'uk-UA', {
            timeZone: 'Europe/Prague',
            hour: lang === 'sk' ? 'numeric' : '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).format(new Date(iso));
    } catch {
        return '';
    }
}

/** "pi 25. 12. 9:00–15:00" (sk) / "пт 25.12 09:00–15:00" (uk) in Prague. */
export function shiftWhenExtra(start: unknown, end: unknown, lang: ExtraLang): string {
    if (!start) return '';
    const d = new Date(String(start));
    if (Number.isNaN(d.getTime())) return '';
    const day = new Intl.DateTimeFormat(lang === 'sk' ? 'sk-SK' : 'uk-UA', { timeZone: 'Europe/Prague', weekday: 'short', day: 'numeric', month: 'numeric' })
        .format(d)
        .replace(/,/g, '');
    const times = end ? `${clockExtra(String(start), lang)}–${clockExtra(String(end), lang)}` : clockExtra(String(start), lang);
    return `${day} ${times}`;
}

/** "3. 2. 2027" (sk) / "03.02.2027" (uk) from "2027-02-03". */
export function docDateExtra(isoDay: string, lang: ExtraLang): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
    if (!m) return isoDay;
    return lang === 'sk' ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : `${m[3]}.${m[2]}.${m[1]}`;
}

// Absence types — accusative ("žiada o dovolenku", "просить відпустку") and nominative.
const KIND_ACC: Record<ExtraLang, Record<string, string>> = {
    sk: {
        vacation: 'dovolenku', sick: 'PN', other: 'voľno', ocr: 'OČR', comp_time: 'náhradné voľno',
        unpaid: 'neplatené voľno', doctor: 'návštevu lekára', sick_day: 'sick day', business_trip: 'služobnú cestu',
        home_office: 'home office', parental: 'materskú / rodičovskú', obstacle: 'prekážku na strane zamestnávateľa',
    },
    uk: {
        vacation: 'відпустку', sick: 'лікарняний', other: 'відсутність', ocr: 'догляд за членом родини (OČR)', comp_time: 'відгул',
        unpaid: 'відпустку за свій рахунок', doctor: 'візит до лікаря', sick_day: 'sick day', business_trip: 'відрядження',
        home_office: 'роботу з дому', parental: 'декретну відпустку', obstacle: 'простій з вини роботодавця',
    },
};
export const KIND_NOM_EXTRA: Record<ExtraLang, Record<string, string>> = {
    sk: {
        vacation: 'dovolenka', sick: 'PN', other: 'voľno', ocr: 'OČR', comp_time: 'náhradné voľno',
        unpaid: 'neplatené voľno', doctor: 'lekár', sick_day: 'sick day', business_trip: 'služobná cesta',
        home_office: 'home office', parental: 'materská / rodičovská', obstacle: 'prekážka na strane zamestnávateľa',
    },
    uk: {
        vacation: 'відпустка', sick: 'лікарняний', other: 'відсутність', ocr: 'догляд за членом родини (OČR)', comp_time: 'відгул',
        unpaid: 'відпустка за свій рахунок', doctor: 'візит до лікаря', sick_day: 'sick day', business_trip: 'відрядження',
        home_office: 'робота з дому', parental: 'декретна відпустка', obstacle: 'простій з вини роботодавця',
    },
};

const DOC_TYPE: Record<ExtraLang, Record<string, string>> = {
    sk: {
        contract: 'Pracovná zmluva', agreement: 'Dohoda DPP / DPČ', health_card: 'Zdravotný preukaz',
        food_card: 'Potravinársky preukaz', safety_training: 'Školenie BOZP', other: 'Dokument',
    },
    uk: {
        contract: 'Трудовий договір', agreement: 'Угода DPP / DPČ', health_card: 'Медична довідка',
        food_card: 'Санітарна книжка', safety_training: 'Інструктаж з охорони праці (BOZP)', other: 'Документ',
    },
};

/** "N shifts" in sk / uk. */
export function shiftsCountExtra(n: number, lang: ExtraLang): string {
    return `${n} ${plural(lang, n, ['zmena', 'zmeny', 'zmien'], ['зміна', 'зміни', 'змін'])}`;
}

/** The morning digest's body in sk / uk. */
export function digestBodyExtra(v: { shifts?: number; people?: number; open?: number; requests?: number }, lang: ExtraLang): string {
    const n = (k: unknown) => Math.max(0, Number(k) || 0);
    const sk = lang === 'sk';
    const shifts = n(v.shifts);
    const people = n(v.people);
    const open = n(v.open);
    const req = n(v.requests);
    const parts: string[] = [];
    if (shifts > 0) {
        parts.push(shiftsCountExtra(shifts, lang));
        parts.push(`${people} ${plural(lang, people, ['človek', 'ľudia', 'ľudí'], ['людина', 'людини', 'людей'])}`);
    } else {
        parts.push(sk ? 'dnes žiadne zmeny' : 'сьогодні змін немає');
    }
    if (open > 0) parts.push(`${open} ${plural(lang, open, ['voľná zmena', 'voľné zmeny', 'voľných zmien'], ['вільна зміна', 'вільні зміни', 'вільних змін'])}`);
    if (req > 0) parts.push(`${req} ${plural(lang, req, ['žiadosť čaká', 'žiadosti čakajú', 'žiadostí čaká'], ['запит чекає', 'запити чекають', 'запитів чекають'])}`);
    return parts.join(' · ');
}

/** A document reminder in sk / uk (see documentExpiringCopy in notify.ts). */
export function documentExpiringExtra(
    v: { who?: string; type?: string; name?: string; date?: string; days?: number },
    lang: ExtraLang,
): { title: string; body: string } {
    const sk = lang === 'sk';
    const days = Number(v.days ?? 0);
    const type = String(v.type ?? 'other');
    const what = type === 'other' && v.name ? String(v.name) : (DOC_TYPE[lang][type] ?? DOC_TYPE[lang].other);
    const date = v.date ? docDateExtra(String(v.date), lang) : '';
    const lead = v.who ? `${v.who} — ${what}` : what;
    if (days < 0)
        return sk
            ? { title: 'Dokument vypršal', body: `${lead}: platnosť skončila ${date}.` }
            : { title: 'Термін дії документа минув', body: `${lead}: термін дії закінчився ${date}.` };
    if (days === 0)
        return sk
            ? { title: 'Dokument dnes vyprší', body: `${lead}: platí len do dnes (${date}).` }
            : { title: 'Документ спливає сьогодні', body: `${lead}: дійсний лише до сьогодні (${date}).` };
    const left = sk
        ? `${skPlural(days, 'zostáva', 'zostávajú', 'zostáva')} ${days} ${skPlural(days, 'deň', 'dni', 'dní')}`
        : `${ukPlural(days, 'залишився', 'залишилося', 'залишилося')} ${days} ${ukPlural(days, 'день', 'дні', 'днів')}`;
    return sk
        ? { title: 'Dokument čoskoro vyprší', body: `${lead}: platí do ${date} (${left}).` }
        : { title: 'Документ скоро спливає', body: `${lead}: дійсний до ${date} (${left}).` };
}

/**
 * Title + body for a keyed notification in sk / uk; null when the key isn't
 * covered here (the caller falls back to cs / en). Same variables as render().
 */
export function renderExtra(key: string | undefined, v: Vars, lang: ExtraLang): { title: string; body: string } | null {
    const sk = lang === 'sk';
    const actor = String(v.actor ?? (sk ? 'Niekto' : 'Хтось'));
    const who = String(v.who ?? (sk ? 'Člen tímu' : 'Член команди'));
    const loc = v.loc ? String(v.loc) : '';
    const atLoc = loc ? (sk ? ` v ${loc}` : ` · ${loc}`) : '';
    const n = Number(v.count ?? 1);
    const kind = String(v.kind ?? 'other');
    const kindAcc = KIND_ACC[lang][kind] ?? KIND_ACC[lang].other;
    const kindNom = KIND_NOM_EXTRA[lang][kind] ?? KIND_NOM_EXTRA[lang].other;
    const range = String(v.range ?? '');
    const when = v.when ? String(v.when) : '';
    const yours = (count: number) =>
        sk
            ? count === 1 ? 'jednu vašu zmenu' : `${count} ${skPlural(count, 'vašu zmenu', 'vaše zmeny', 'vašich zmien')}`
            : count === 1 ? 'одну вашу зміну' : `${count} ${ukPlural(count, 'вашу зміну', 'ваші зміни', 'ваших змін')}`;

    switch (key) {
        case 'create':
            return sk
                ? { title: 'Nová zmena', body: `${actor} vám pridal(a) zmenu${when ? `: ${when}` : ' do rozpisu'}.` }
                : { title: 'Нова зміна', body: `${actor} додав(ла) вам зміну${when ? `: ${when}` : ' у графік'}.` };
        case 'update':
            return sk
                ? { title: 'Úprava zmeny', body: `${actor} upravil(a) vašu zmenu${when ? `: ${when}` : ''}.` }
                : { title: 'Зміну оновлено', body: `${actor} змінив(ла) вашу зміну${when ? `: ${when}` : ''}.` };
        case 'delete':
            return sk
                ? { title: 'Zmena odobratá', body: `${actor} odobral(a) vašu zmenu${when ? `: ${when}` : ''}.` }
                : { title: 'Зміну прибрано', body: `${actor} прибрав(ла) вашу зміну${when ? `: ${when}` : ''}.` };
        case 'name_request_approved':
            return sk
                ? { title: 'Zmena mena schválená', body: 'Vaša žiadosť o zmenu mena bola schválená.' }
                : { title: 'Зміну імені схвалено', body: 'Ваш запит на зміну імені схвалено.' };
        case 'name_request_rejected':
            return sk
                ? { title: 'Zmena mena zamietnutá', body: 'Vaša žiadosť o zmenu mena bola zamietnutá.' }
                : { title: 'Зміну імені відхилено', body: 'Ваш запит на зміну імені відхилено.' };
        case 'late': {
            const mins = v.bucket === '60' ? (sk ? '1+ hodinu' : '1+ годину') : (sk ? '15+ min' : '15+ хв');
            return sk
                ? { title: 'Zmena nezačatá', body: `${who} sa neprihlásil(a)${atLoc} — ${mins} meškanie.` }
                : { title: 'Зміну не розпочато', body: `${who} не відмітився(-лась)${atLoc} — запізнення ${mins}.` };
        }
        case 'shift_reminder': {
            const at = v.start ? clockExtra(String(v.start), lang) : '';
            return sk
                ? { title: 'Zmena o hodinu', body: `Vaša zmena začína${at ? ` o ${at}` : ' čoskoro'}${loc ? ` · ${loc}` : ''}.` }
                : { title: 'Зміна за годину', body: `Ваша зміна починається${at ? ` о ${at}` : ' незабаром'}${loc ? ` · ${loc}` : ''}.` };
        }
        case 'daily_digest':
            return {
                title: sk ? 'Dnešný prehľad' : 'Сьогодні коротко',
                body: digestBodyExtra({ shifts: Number(v.shifts), people: Number(v.people), open: Number(v.open), requests: Number(v.requests) }, lang),
            };
        case 'document_expiring':
            return documentExpiringExtra(
                { who: v.who ? String(v.who) : '', type: String(v.type ?? 'other'), name: String(v.name ?? ''), date: String(v.date ?? ''), days: Number(v.days ?? 0) },
                lang,
            );
        case 'schedule_published':
            // The app then asks the member to confirm reading it (rota read log).
            return sk
                ? { title: 'Rozpis zverejnený', body: `${actor} zverejnil(a) váš rozpis — ${shiftsCountExtra(n, 'sk')}. Potvrďte v aplikácii, že ste ho prečítali.` }
                : { title: 'Графік опубліковано', body: `${actor} опублікував(ла) ваш графік — ${shiftsCountExtra(n, 'uk')}. Підтвердьте в застосунку, що ви його прочитали.` };
        case 'rota_ack_reminder': {
            const month = monthNameExtra(String(v.month ?? ''), lang);
            return sk
                ? { title: 'Potvrďte rozpis', body: `${actor} vás prosí o potvrdenie, že ste prečítali rozpis${month ? ` na ${month}` : ''}.` }
                : { title: 'Підтвердьте графік', body: `${actor} просить підтвердити, що ви прочитали графік${month ? ` на ${month}` : ''}.` };
        }
        case 'schedule_updated':
            return sk
                ? { title: 'Zmena rozpisu', body: `${actor} upravil(a) ${yours(n)}${atLoc}.` }
                : { title: 'Графік змінено', body: `${actor} змінив(ла) ${yours(n)}${atLoc}.` };
        case 'schedule_removed':
            return sk
                ? { title: 'Zmeny odobraté', body: `${actor} odobral(a) ${yours(n)}${atLoc}.` }
                : { title: 'Зміни прибрано', body: `${actor} прибрав(ла) ${yours(n)}${atLoc}.` };
        case 'timeoff_requested':
            return sk
                ? { title: 'Žiadosť o voľno', body: `${who} žiada o ${kindAcc}: ${range}.` }
                : { title: 'Запит на відсутність', body: `${who} просить ${kindAcc}: ${range}.` };
        case 'timeoff_approved':
            return sk
                ? { title: 'Voľno schválené', body: `Vaša žiadosť o ${kindAcc} (${range}) bola schválená.` }
                : { title: 'Відсутність схвалено', body: `Ваш запит (${kindNom}, ${range}) схвалено.` };
        case 'timeoff_declined':
            return sk
                ? { title: 'Voľno zamietnuté', body: `Vaša žiadosť o ${kindAcc} (${range}) bola zamietnutá.` }
                : { title: 'Відсутність відхилено', body: `Ваш запит (${kindNom}, ${range}) відхилено.` };
        case 'profile_updated': {
            const fields = String(v.fields ?? (sk ? 'profil' : 'профіль'));
            return sk
                ? { title: 'Profil upravený', body: `${actor} upravil(a) váš ${fields}.` }
                : { title: 'Профіль оновлено', body: `${actor} оновив(ла) ваш ${fields}.` };
        }
        case 'swap_taken':
            return sk
                ? { title: 'Niekto berie vašu zmenu', body: `${v.taker || 'Kolega'} berie vašu zmenu${when ? ` (${when})` : ''}. Čaká na schválenie.` }
                : { title: 'Вашу зміну беруть', body: `${v.taker || 'Колега'} бере вашу зміну${when ? ` (${when})` : ''}. Очікує на схвалення.` };
        case 'swap_requested':
            return sk
                ? { title: 'Výmena na schválenie', body: `${v.from || '—'} → ${v.taker || '—'}${when ? ` · ${when}` : ''}` }
                : { title: 'Обмін на схвалення', body: `${v.from || '—'} → ${v.taker || '—'}${when ? ` · ${when}` : ''}` };
        case 'swap_approved':
            return sk
                ? { title: 'Výmena schválená', body: `Výmena zmeny${when ? ` (${when})` : ''} bola schválená.` }
                : { title: 'Обмін схвалено', body: `Обмін змінами${when ? ` (${when})` : ''} схвалено.` };
        case 'swap_declined':
            return sk
                ? { title: 'Výmena zamietnutá', body: `Výmena zmeny${when ? ` (${when})` : ''} bola zamietnutá.` }
                : { title: 'Обмін відхилено', body: `Обмін змінами${when ? ` (${when})` : ''} відхилено.` };
        case 'request_submitted': {
            // Complaints never put their text on a lock screen.
            if (v.kind === 'complaint')
                return sk
                    ? { title: 'Nová sťažnosť', body: v.anonymous ? 'Bola podaná anonymná sťažnosť.' : `${who} podal(a) sťažnosť.` }
                    : { title: 'Нова скарга', body: v.anonymous ? 'Надійшла анонімна скарга.' : `${who} подав(ла) скаргу.` };
            if (v.kind === 'role')
                return sk
                    ? { title: 'Žiadosť o rolu', body: `${who} žiada o rolu ${v.role || '—'}.` }
                    : { title: 'Запит на роль', body: `${who} просить роль ${v.role || '—'}.` };
            return sk
                ? { title: 'Nová žiadosť', body: `${who}: ${v.subject || 'žiadosť'}` }
                : { title: 'Новий запит', body: `${who}: ${v.subject || 'запит'}` };
        }
        case 'request_approved':
        case 'request_declined': {
            const ok = key === 'request_approved';
            const what = v.kind === 'role' ? (v.role ? (sk ? `o rolu ${v.role}` : `на роль ${v.role}`) : '') : String(v.subject || '');
            const detail = what ? ` ${v.kind === 'role' ? what : sk ? `„${what}“` : `«${what}»`}` : '';
            return sk
                ? { title: ok ? 'Žiadosť schválená' : 'Žiadosť zamietnutá', body: `Vaša žiadosť${detail} bola ${ok ? 'schválená' : 'zamietnutá'}.` }
                : { title: ok ? 'Запит схвалено' : 'Запит відхилено', body: `Ваш запит${detail} ${ok ? 'схвалено' : 'відхилено'}.` };
        }
        case 'open_shift_posted': {
            const what = [shiftWhenExtra(v.start, v.end, lang), loc, v.role ? String(v.role) : ''].filter(Boolean).join(' · ');
            return sk
                ? { title: 'Voľná zmena', body: `${what}. Vezmete si ju?` }
                : { title: 'Вільна зміна', body: `${what}. Візьмете?` };
        }
        case 'open_shift_claimed': {
            const what = [shiftWhenExtra(v.start, v.end, lang), loc].filter(Boolean).join(' · ');
            return sk
                ? { title: 'Voľná zmena obsadená', body: `${v.taker || 'Kolega'} si vzal(a) zmenu ${what}. Pridajte ju do rozpisu.` }
                : { title: 'Вільну зміну взято', body: `${v.taker || 'Колега'} взяв(ла) зміну ${what}. Додайте її в графік.` };
        }
        case 'name_request_new':
            return sk
                ? { title: 'Nová žiadosť o zmenu mena', body: 'Člen tímu požiadal o zmenu mena.' }
                : { title: 'Новий запит на зміну імені', body: 'Член команди просить змінити ім’я.' };
        default:
            // feedback_new (owner-only) and anything new: cs / en.
            return null;
    }
}
