/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * --- FAKE SUPABASE CLIENT (screenshot harness only) ---
 * Swapped in for `@shared/api/supabaseClient` by tools/screenshots/vite.config.ts.
 * An in-memory PostgREST look-alike over the invented demo dataset in
 * ./demoData.ts: enough of supabase-js (query builder with embeds + filters,
 * mutations, RPCs, auth, realtime, functions) for the real app pages to render.
 * It never makes a network request.
 */
import { buildDemoData, DEMO_USER_ID, type Row, type Tables } from './demoData';
import { E2E_AUTH_KEY, E2E_DB_KEY, E2E_INVITES_KEY, E2E_PASSWORD } from './e2eConstants';
import { fakeOrgAnalytics } from './analytics';
import { fakeHoursYtd } from './hoursYtd';
import { agreementHoursMissing, agreementVacationHours, AGREEMENT_VACATION_MIN_WORKED_HOURS, AGREEMENT_VACATION_WEEKLY_HOURS } from '../../../src/shared/labourLaw';
import { venueNetworkOf } from '../../../src/features/locations/venueNetwork/ipMatch';

// --- E2E mode -----------------------------------------------------------------------
// `localStorage['demo-auth']` set (by the Playwright tests) turns on the fake auth
// below and keeps the dataset in sessionStorage, so a reload or a full-page
// navigation sees earlier writes. Without it nothing changes for the screenshots.
const readStorage = (store: () => Storage, key: string): string | null => {
    try {
        return store().getItem(key);
    } catch {
        return null;
    }
};
// Replaced at build time by tools/screenshots/vite.config.ts (`define`).
const DEMO = (import.meta as ImportMeta & { env: { VITE_DEMO_BUILD?: string } }).env.VITE_DEMO_BUILD === '1';
// The public demo (shiftella.app/demo/) is always the signed-in owner, in memory only.
let e2eAuth: string | null = DEMO ? null : readStorage(() => localStorage, E2E_AUTH_KEY);
const e2e = e2eAuth !== null;

function loadDb(): Tables {
    const saved = e2e ? readStorage(() => sessionStorage, E2E_DB_KEY) : null;
    if (saved) {
        try {
            return JSON.parse(saved) as Tables;
        } catch {
            /* fall through to a fresh dataset */
        }
    }
    return buildDemoData();
}
const db: Tables = loadDb();
function persist() {
    if (!e2e) return;
    try {
        sessionStorage.setItem(E2E_DB_KEY, JSON.stringify(db));
    } catch {
        /* quota / storage off: the tab just forgets on reload */
    }
}

/** What the app asked the backend for — tests read it via `window.__fakeSupabase`. */
const fake = {
    calls: [] as { name: string; args: unknown }[],
    outbox: [] as { to: string; kind: string; link: string }[],
};
function record(name: string, args: unknown) {
    fake.calls.push({ name, args: JSON.parse(JSON.stringify(args ?? null)) });
}
if (e2e) (window as unknown as { __fakeSupabase: typeof fake }).__fakeSupabase = fake;

// --- Foreign keys (just the ones the app's select strings embed through) ------
interface Fk {
    name: string;
    table: string;
    column: string;
    ref: string;
    refColumn: string;
}
const fk = (table: string, column: string, ref: string, refColumn = 'id'): Fk => ({
    name: `${table}_${column}_fkey`,
    table,
    column,
    ref,
    refColumn,
});
const FKS: Fk[] = [
    fk('profiles', 'role', 'roles', 'name'),
    fk('profiles', 'org_role_id', 'org_roles'),
    fk('profiles', 'organization_id', 'organizations'),
    fk('locations', 'organization_id', 'organizations'),
    fk('org_roles', 'organization_id', 'organizations'),
    fk('org_role_permissions', 'role_id', 'org_roles'),
    fk('shifts', 'user_id', 'profiles'),
    fk('shifts', 'location_id', 'locations'),
    fk('scheduled_shifts', 'user_id', 'profiles'),
    fk('scheduled_shifts', 'location_id', 'locations'),
    fk('time_off', 'user_id', 'profiles'),
    fk('open_shifts', 'claimed_by', 'profiles'),
    fk('open_shifts', 'location_id', 'locations'),
    fk('shift_swaps', 'shift_id', 'scheduled_shifts'),
    fk('shift_swaps', 'from_user', 'profiles'),
    fk('shift_swaps', 'taker_id', 'profiles'),
    fk('announcements', 'author_id', 'profiles'),
    fk('shift_notes', 'author_id', 'profiles'),
    fk('shift_notes', 'shift_id', 'shifts'),
    fk('shift_notes', 'location_id', 'locations'),
    fk('availability', 'user_id', 'profiles'),
    fk('name_change_requests', 'user_id', 'profiles'),
    fk('app_feedback', 'user_id', 'profiles'),
    fk('app_feedback', 'organization_id', 'organizations'),
];

type Relation = { table: string; many: boolean; local: string; foreign: string };

function resolveRelation(parent: string, target: string, hint: string | null): Relation {
    const toOne = (f: Fk): Relation => ({ table: f.ref, many: false, local: f.column, foreign: f.refColumn });
    const toMany = (f: Fk): Relation => ({ table: f.table, many: true, local: f.refColumn, foreign: f.column });
    if (hint) {
        const f = FKS.find((x) => x.name === hint) ?? FKS.find((x) => x.table === parent && x.column === hint);
        if (!f) throw new Error(`[fake-supabase] unknown FK hint ${parent}->${target}!${hint}`);
        return f.table === parent ? toOne(f) : toMany(f);
    }
    // `profiles:user_id(...)` / `role(...)`: the name is a FK column of the parent.
    const byColumn = FKS.find((x) => x.table === parent && x.column === target);
    if (byColumn) return toOne(byColumn);
    const out = FKS.find((x) => x.table === parent && x.ref === target);
    if (out) return toOne(out);
    const inn = FKS.find((x) => x.table === target && x.ref === parent);
    if (inn) return toMany(inn);
    throw new Error(`[fake-supabase] no relation ${parent} -> ${target}`);
}

// --- Select parser --------------------------------------------------------------
type SelectItem =
    | { kind: 'all' }
    | { kind: 'col'; name: string; alias: string }
    | { kind: 'embed'; alias: string; target: string; hint: string | null; inner: SelectItem[] };

function splitTop(s: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of s) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
            out.push(cur);
            cur = '';
        } else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map((x) => x.trim()).filter(Boolean);
}

function parseSelect(s: string): SelectItem[] {
    return splitTop(s.replace(/\s+/g, ' ')).map((item): SelectItem => {
        if (item === '*') return { kind: 'all' };
        const paren = item.indexOf('(');
        if (paren === -1) {
            const [a, b] = item.includes(':') ? item.split(':') : [item, item];
            return { kind: 'col', alias: a.trim(), name: b.trim() };
        }
        const head = item.slice(0, paren).trim();
        const inner = parseSelect(item.slice(paren + 1, item.lastIndexOf(')')));
        let alias = head;
        let rest = head;
        if (head.includes(':')) [alias, rest] = head.split(':').map((x) => x.trim());
        const [target, hint] = rest.includes('!') ? rest.split('!') : [rest, null];
        const cleanHint = hint ? hint.replace(/^inner$/, '') || null : null;
        // Like PostgREST: `locations!some_fkey(...)` without an alias keys the result as `locations`.
        if (!head.includes(':')) alias = target;
        return { kind: 'embed', alias: alias.trim(), target: target.trim(), hint: cleanHint, inner };
    });
}

function project(table: string, row: Row, items: SelectItem[]): Row {
    const out: Row = {};
    for (const it of items) {
        if (it.kind === 'all') Object.assign(out, row);
        else if (it.kind === 'col') out[it.alias] = row[it.name] ?? null;
        else {
            const rel = resolveRelation(table, it.target, it.hint);
            const rows = (db[rel.table] ?? []).filter((r) => r[rel.foreign] != null && r[rel.foreign] === row[rel.local]);
            out[it.alias] = rel.many
                ? rows.map((r) => project(rel.table, r, it.inner))
                : rows[0]
                  ? project(rel.table, rows[0], it.inner)
                  : null;
        }
    }
    return out;
}

// --- Filters --------------------------------------------------------------------
type Pred = (r: Row) => boolean;

const cmp = (a: unknown, b: unknown): number => {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b));
};
const parseLiteral = (v: string): unknown => {
    if (v === 'null') return null;
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v.replace(/^"(.*)"$/, '$1');
};

function opPred(col: string, op: string, value: unknown): Pred {
    switch (op) {
        case 'eq':
            return (r) => r[col] === value || (r[col] != null && value != null && String(r[col]) === String(value));
        case 'neq':
            return (r) => r[col] != null && String(r[col]) !== String(value);
        case 'gt':
            return (r) => r[col] != null && cmp(r[col], value) > 0;
        case 'gte':
            return (r) => r[col] != null && cmp(r[col], value) >= 0;
        case 'lt':
            return (r) => r[col] != null && cmp(r[col], value) < 0;
        case 'lte':
            return (r) => r[col] != null && cmp(r[col], value) <= 0;
        case 'is':
            return (r) => (value === null ? r[col] == null : r[col] === value);
        case 'in': {
            const list = (Array.isArray(value) ? value : String(value).replace(/^\(|\)$/g, '').split(',')).map(String);
            return (r) => r[col] != null && list.includes(String(r[col]));
        }
        case 'like':
        case 'ilike': {
            const re = new RegExp(`^${String(value).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, op === 'ilike' ? 'i' : '');
            return (r) => r[col] != null && re.test(String(r[col]));
        }
        case 'contains':
        case 'cs': {
            const want = Array.isArray(value) ? value : [value];
            return (r) => Array.isArray(r[col]) && want.every((w) => (r[col] as unknown[]).includes(w));
        }
        default:
            console.warn(`[fake-supabase] unsupported operator ${op}`);
            return () => true;
    }
}

function parseOr(expr: string): Pred {
    const parts = splitTop(expr).map((p): Pred => {
        const and = p.match(/^and\((.*)\)$/);
        if (and) {
            const preds = splitTop(and[1]).map((x) => parseOr(x));
            return (r) => preds.every((f) => f(r));
        }
        const [col, op, ...rest] = p.split('.');
        const raw = rest.join('.');
        if (op === 'not') {
            const [op2, ...r2] = rest;
            const inner = opPred(col, op2, op2 === 'in' ? r2.join('.') : parseLiteral(r2.join('.')));
            return (r) => !inner(r);
        }
        return opPred(col, op, op === 'in' ? raw : parseLiteral(raw));
    });
    return (r) => parts.some((f) => f(r));
}

// --- Query builder --------------------------------------------------------------
let seq = 1000;
// E2E rows outlive the page (sessionStorage), so they need ids a reload can't repeat.
const uuid = () => (e2e && crypto.randomUUID ? crypto.randomUUID() : `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`);

type Result = { data: any; error: any; count?: number | null; status: number; statusText: string };

class Query implements PromiseLike<Result> {
    private preds: Pred[] = [];
    private orders: { col: string; asc: boolean }[] = [];
    private lim: number | null = null;
    private offset = 0;
    private selectStr: string | null = null;
    private countMode = false;
    private head = false;
    private singleMode: 'one' | 'maybe' | null = null;
    private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    private payload: Row[] = [];
    private patch: Row = {};
    private conflict = 'id';
    private ignoreDuplicates = false;
    private table: string;

    constructor(table: string) {
        this.table = table;
        if (!db[table]) db[table] = [];
    }

    select(cols = '*', opts?: { count?: string; head?: boolean }) {
        this.selectStr = cols;
        if (opts?.count) this.countMode = true;
        if (opts?.head) this.head = true;
        return this;
    }
    insert(rows: Row | Row[]) {
        this.op = 'insert';
        this.payload = Array.isArray(rows) ? rows : [rows];
        return this;
    }
    upsert(rows: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
        this.op = 'upsert';
        this.payload = Array.isArray(rows) ? rows : [rows];
        if (opts?.onConflict) this.conflict = opts.onConflict;
        // ON CONFLICT DO NOTHING: an existing row stays as it is.
        this.ignoreDuplicates = !!opts?.ignoreDuplicates;
        return this;
    }
    update(patch: Row) {
        this.op = 'update';
        this.patch = patch;
        return this;
    }
    delete() {
        this.op = 'delete';
        return this;
    }

    eq(c: string, v: unknown) { this.preds.push(opPred(c, 'eq', v)); return this; }
    neq(c: string, v: unknown) { this.preds.push(opPred(c, 'neq', v)); return this; }
    gt(c: string, v: unknown) { this.preds.push(opPred(c, 'gt', v)); return this; }
    gte(c: string, v: unknown) { this.preds.push(opPred(c, 'gte', v)); return this; }
    lt(c: string, v: unknown) { this.preds.push(opPred(c, 'lt', v)); return this; }
    lte(c: string, v: unknown) { this.preds.push(opPred(c, 'lte', v)); return this; }
    is(c: string, v: unknown) { this.preds.push(opPred(c, 'is', v)); return this; }
    in(c: string, v: unknown[]) { this.preds.push(opPred(c, 'in', v)); return this; }
    like(c: string, v: string) { this.preds.push(opPred(c, 'like', v)); return this; }
    ilike(c: string, v: string) { this.preds.push(opPred(c, 'ilike', v)); return this; }
    contains(c: string, v: unknown) { this.preds.push(opPred(c, 'contains', v)); return this; }
    match(obj: Row) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
    filter(c: string, op: string, v: unknown) { this.preds.push(opPred(c, op, v)); return this; }
    not(c: string, op: string, v: unknown) { const p = opPred(c, op, v); this.preds.push((r) => !p(r)); return this; }
    or(expr: string) { this.preds.push(parseOr(expr)); return this; }
    order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending !== false }); return this; }
    limit(n: number) { this.lim = n; return this; }
    range(from: number, to: number) { this.offset = from; this.lim = to - from + 1; return this; }
    maybeSingle() { this.singleMode = 'maybe'; return this; }
    single() { this.singleMode = 'one'; return this; }
    abortSignal() { return this; }
    returns() { return this; }
    throwOnError() { return this; }

    private matches(r: Row) {
        return this.preds.every((p) => p(r));
    }

    private run(): Result {
        const rows = db[this.table];
        let affected: Row[] = [];
        const now = new Date().toISOString();
        if (this.op === 'insert' || this.op === 'upsert') {
            // shifts_one_open_per_user (20261222010001): one running shift per person.
            if (this.table === 'shifts' && this.op === 'insert') {
                const clash = this.payload.some((p) => p.ended_at == null && rows.some((r) => r.user_id === p.user_id && r.ended_at == null));
                if (clash) {
                    return {
                        data: null,
                        error: { code: '23505', message: 'duplicate key value violates unique constraint "shifts_one_open_per_user"', details: '', hint: '' },
                        status: 409,
                        statusText: 'Conflict',
                    };
                }
            }
            const keys = this.conflict.split(',').map((k) => k.trim());
            for (const p of this.payload) {
                const existing = this.op === 'upsert' ? rows.find((r) => keys.every((k) => p[k] !== undefined && r[k] === p[k])) : undefined;
                if (existing && this.ignoreDuplicates) continue;
                if (existing) {
                    Object.assign(existing, p, { updated_at: now });
                    affected.push(existing);
                } else {
                    // Column defaults the real tables have (e.g. a new clock-in has no end yet).
                    const defaults: Row = this.table === 'shifts' ? { ended_at: null, previous_location_id: null } : {};
                    // shift_confirmations: confirmed_at defaults to now() (the app's schema requires it).
                    if (this.table === 'shift_confirmations') Object.assign(defaults, { confirmed_at: now });
                    if (this.table === 'location_settings') Object.assign(defaults, { open_time: null, close_time: null, timezone: 'Europe/Prague', break_minutes: 0, network_check: false });
                    // shift_notes: the DB trigger copies the location from the shift.
                    if (this.table === 'shift_notes') {
                        const shift = (db.shifts ?? []).find((x) => x.id === p.shift_id);
                        Object.assign(defaults, { location_id: shift?.location_id ?? null, handover: false, demo_batch: null });
                    }
                    // time_off: a request that sets its own hours is part-day (hours_auto = false), like the DB trigger.
                    if (this.table === 'time_off') Object.assign(defaults, { hours_auto: p.hours == null });
                    // app_feedback: the database fills sender, organization and status (BEFORE INSERT trigger).
                    let forced: Row = {};
                    if (this.table === 'app_feedback') {
                        const me = currentProfile();
                        // priority: a real (Stripe) Business subscription — mirrors _org_priority_support().
                        const sub = (db.subscriptions ?? []).find((x) => x.organization_id === me?.organization_id);
                        const priority =
                            !!sub && sub.plan === 'business' && !!sub.stripe_subscription_id && ['active', 'trialing', 'past_due'].includes(String(sub.status));
                        forced = { user_id: me?.id ?? null, organization_id: me?.organization_id ?? null, status: 'new', priority };
                        Object.assign(defaults, { may_contact: false, route: null, app_version: null, language: null, user_agent: null });
                    }
                    const row: Row = { id: uuid(), created_at: now, updated_at: now, ...defaults, ...p, ...forced };
                    rows.push(row);
                    affected.push(row);
                }
            }
        } else if (this.op === 'update') {
            affected = rows.filter((r) => this.matches(r));
            for (const r of affected) Object.assign(r, this.patch);
        } else if (this.op === 'delete') {
            affected = rows.filter((r) => this.matches(r));
            db[this.table] = rows.filter((r) => !affected.includes(r));
        } else {
            affected = rows.filter((r) => this.matches(r));
        }

        if (this.op !== 'select') {
            record(`${this.op}.${this.table}`, this.op === 'update' ? this.patch : this.op === 'delete' ? null : this.payload);
            persist();
        }
        if (this.op !== 'select' && this.selectStr === null) {
            return { data: null, error: null, status: 201, statusText: 'OK' };
        }
        let list = [...affected];
        for (const o of [...this.orders].reverse()) {
            list.sort((a, b) => {
                const av = a[o.col];
                const bv = b[o.col];
                if (av == null && bv == null) return 0;
                if (av == null) return o.asc ? 1 : -1;
                if (bv == null) return o.asc ? -1 : 1;
                return o.asc ? cmp(av, bv) : -cmp(av, bv);
            });
        }
        const count = list.length;
        if (this.lim !== null || this.offset) list = list.slice(this.offset, this.lim !== null ? this.offset + this.lim : undefined);
        const items = parseSelect(this.selectStr ?? '*');
        const data = list.map((r) => project(this.table, r, items));
        if (this.head) return { data: null, error: null, count, status: 200, statusText: 'OK' };
        if (this.singleMode) {
            if (data.length === 0 && this.singleMode === 'maybe') return { data: null, error: null, status: 200, statusText: 'OK' };
            if (data.length !== 1) {
                return {
                    data: null,
                    error: { code: 'PGRST116', message: `JSON object requested, multiple (or no) rows returned (${this.table})`, details: '', hint: '' },
                    status: 406,
                    statusText: 'Not Acceptable',
                };
            }
            return { data: data[0], error: null, status: 200, statusText: 'OK' };
        }
        return { data, error: null, count: this.countMode ? count : null, status: 200, statusText: 'OK' };
    }

    then<T1 = Result, T2 = never>(onOk?: ((v: Result) => T1 | PromiseLike<T1>) | null, onErr?: ((e: unknown) => T2 | PromiseLike<T2>) | null) {
        return new Promise<Result>((resolve, reject) => {
            // A tick of latency, like the network — lets loaders mount and settle.
            setTimeout(() => {
                try {
                    resolve(this.run());
                } catch (e) {
                    console.error(e);
                    reject(e);
                }
            }, 5);
        }).then(onOk, onErr);
    }
}

// --- RPCs -------------------------------------------------------------------------
// --- Write RPCs (mirror the SQL functions closely enough for the demo / e2e) --------
// Before these existed, an unknown RPC quietly "succeeded" and nothing changed — in the
// public demo, approving a swap or a name change did nothing. A throw becomes { error }.
const nowIso = () => new Date().toISOString();
const meId = () => String(currentProfile()?.id ?? DEMO_USER_ID);
const nameOf = (uid: unknown) => {
    const p = db.profiles.find((x) => x.id === uid);
    return p ? [p.first_name, p.last_name].filter(Boolean).join(' ') || String(p.username) : null;
};
function mustFind(table: string, rowId: unknown): Row {
    const row = (db[table] ?? []).find((r) => r.id === rowId);
    if (!row) throw new Error('Not found.');
    return row;
}
function done<T>(v: T): T {
    persist();
    return v;
}
/** admin_create_shift / admin_update_shift (20261222010000): no end more than 5 min ahead. */
function assertEndNotInFuture(endedAt: unknown) {
    if (endedAt && Date.parse(String(endedAt)) > Date.now() + 5 * 60_000) {
        throw new Error("SHIFT_END_IN_FUTURE: The end time can't be in the future.");
    }
}

/** Rota read status of a local month (YYYY-MM), mirroring rota_read_status(). */
function rotaStatus(month: string): Row[] {
    const byUser = new Map<string, { count: number; first: string | null; last: string | null }>();
    for (const s of db.scheduled_shifts) {
        if (!s.published) continue;
        const d = new Date(String(s.starts_at));
        if (`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` !== month) continue;
        const e = byUser.get(String(s.user_id)) ?? { count: 0, first: null, last: null };
        const p = (s.published_at as string | null) ?? null;
        e.count++;
        if (p && (!e.first || p < e.first)) e.first = p;
        if (p && (!e.last || p > e.last)) e.last = p;
        byUser.set(String(s.user_id), e);
    }
    return [...byUser].map(([uid, e]) => {
        const change = (db.rota_changes ?? []).find((c) => c.user_id === uid && c.month_start === `${month}-01`)?.changed_at as string | undefined;
        const last = [e.last, change].filter(Boolean).sort().pop() ?? null;
        const ack = (db.rota_acknowledgements ?? []).find((a) => a.user_id === uid && a.month_start === `${month}-01`);
        const version = (ack?.published_version as string | null) ?? null;
        return {
            user_id: uid,
            member_name: nameOf(uid),
            shift_count: e.count,
            first_published_at: e.first,
            last_change_at: last,
            acknowledged_at: (ack?.acknowledged_at as string | undefined) ?? null,
            stale: !!ack && !!last && (!version || Date.parse(version) < Date.parse(last)),
        };
    });
}
/** Rota readers (rota.view) get the whole team; others their own row. */
function rotaReader(): boolean {
    const me = currentProfile();
    if (!me) return false;
    if (me.role === 'Superadmin' || me.role === 'Head Admin') return true;
    return (db.org_role_permissions ?? []).some((p) => p.role_id === me.org_role_id && p.area === 'rota' && p.can_read);
}

// --- Kiosk (shared tablet) ------------------------------------------------------------
// Mirrors 20261215120000_kiosk_clock_in.sql closely enough for the demo / e2e. Demo
// members all have the kiosk PIN 1234 except the last one (shows the "no PIN" note).
// The public demo keeps each tab's data to itself, so a code opened in another tab
// (the QR link) is unknown there: any well-formed code pairs the demo's first location,
// with the Today tab showing every location (board_scope 'organization', 20261215170000).
export const DEMO_KIOSK_PIN = '1234';
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const kioskTable = () => (db.kiosk_devices ??= []);
function kioskPins(): Row[] {
    if (!db.member_kiosk_pin) {
        const members = db.profiles.filter((p) => p.role !== 'Superadmin');
        db.member_kiosk_pin = members.slice(0, -1).map((p) => ({ user_id: p.id, pin: DEMO_KIOSK_PIN }));
    }
    return db.member_kiosk_pin;
}
const kioskName = (p: Row) => {
    const first = String(p.first_name ?? '').trim();
    const last = String(p.last_name ?? '').trim();
    return first ? `${first}${last ? ` ${last[0].toUpperCase()}.` : ''}` : last || String(p.username ?? '?');
};
const pairCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
function kioskDevice(token: unknown): Row | null {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
    let d = kioskTable().find((x) => x.token === token);
    if (d?.revoked_at) return null;
    if (!d) {
        // A token from another tab / an earlier visit: the demo adopts it.
        const loc = db.locations.find((l) => !l.archived_at);
        if (!loc) return null;
        d = { id: crypto.randomUUID(), organization_id: loc.organization_id, location_id: loc.id, label: 'Demo', token, paired_at: nowIso(), last_seen_at: nowIso(), show_board: true, board_scope: 'organization', revoked_at: null, created_at: nowIso(), fails: {} };
        kioskTable().push(d);
    }
    d.last_seen_at = nowIso();
    return d;
}
const kioskRows = (orgId: unknown) => kioskTable().filter((d) => d.organization_id === orgId && !d.revoked_at);

/** Profile photos uploaded in this tab (the fake has no Storage). */
const fakeFiles = new Map<string, Blob>();

const rpcs: Record<string, (args: Row) => unknown> = {
    // Team list "Invited" badge (20261222240000): the newest Employee plays the invitee.
    org_pending_invites: () => {
        const p = (db.profiles as Row[]).filter((r) => r.role === 'Employee').slice(-1)[0];
        return p ? [{ user_id: p.id, invited_at: nowIso() }] : [];
    },
    // Undo of a removed rota shift (20261222220000): the fake never deletes the
    // confirmation, so there is nothing to bring back.
    restore_shift_confirmations: () => 0,
    // Push token (migration 20261222040002): moves the token to the signed-in user.
    register_device_token: ({ p_token, p_platform }) => {
        const list = db.device_tokens as Row[];
        const kept = list.filter((r) => r.token !== p_token);
        list.length = 0;
        list.push(...kept, { id: uuid(), user_id: meId(), token: p_token, platform: p_platform, created_at: nowIso(), updated_at: nowIso() });
        return null;
    },
    // GDPR export (migration 20261220120000): the caller's own rows, one key per section.
    export_my_data: () => {
        const me = currentProfile();
        if (!me) throw new Error('not signed in');
        const uid = me.id;
        const t = (name: string) => ((db as Record<string, Row[] | undefined>)[name] ?? []) as Row[];
        const mine = (name: string, col = 'user_id') => t(name).filter((r) => r[col] === uid);
        const org = db.organizations.find((o) => o.id === me.organization_id);
        return {
            exported_at: nowIso(),
            user_id: uid,
            profile: me,
            organization: org ? { id: org.id, name: org.name } : null,
            worked_shifts: mine('shifts'),
            scheduled_shifts: mine('scheduled_shifts'),
            shift_confirmations: mine('shift_confirmations'),
            rota_acknowledgements: mine('rota_acknowledgements'),
            rota_changes: mine('rota_changes'),
            availability: mine('availability'),
            time_off: mine('time_off'),
            leave_settings: mine('member_leave'),
            leave_adjustments: mine('leave_adjustments'),
            swaps: t('shift_swaps').filter((w) => w.from_user === uid || w.to_user === uid || w.taker_id === uid),
            open_shifts_claimed: mine('open_shifts', 'claimed_by'),
            requests: mine('member_requests'),
            name_change_requests: mine('name_change_requests'),
            wages: mine('member_wages'),
            payroll: mine('member_payroll'),
            documents: mine('member_documents').map((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'file_path'))),
            locations: mine('location_roster'),
            venue_network_exemptions: mine('location_network_exemptions'),
            kiosk: { has_pin: mine('member_kiosk_pin').length > 0, wrong_pin_lockouts: [] },
            announcements_posted: mine('announcements', 'author_id'),
            announcements_read: mine('announcement_reads'),
            shift_notes: mine('shift_notes', 'author_id'),
            shift_notes_read: mine('shift_note_reads'),
            notification_settings: mine('notification_preferences')[0] ?? null,
            push_devices: [],
            calendar_feed: { has_link: mine('calendar_feeds').length > 0 },
            telegram: mine('telegram_links')[0] ?? null,
            daily_digests: [],
            activity_about_you: mine('shift_audit_log', 'target_user_id'),
            feedback: mine('app_feedback'),
        };
    },
    // Profile photos (migration 20261219160000).
    set_my_avatar: ({ p_path }) => {
        const me = currentProfile();
        if (!me) return null;
        const old = (me as Row).avatar_path ?? null;
        (me as Row).avatar_path = p_path;
        return old === p_path ? null : old;
    },
    remove_avatar: ({ p_user }) => {
        const p = db.profiles.find((x) => x.id === p_user) as Row | undefined;
        if (!p) return null;
        const old = p.avatar_path ?? null;
        p.avatar_path = null;
        return old;
    },
    // Superadmin org switcher (the real server refuses anyone else).
    superadmin_org_list: () =>
        db.organizations.map((o) => {
            const members = db.profiles.filter((p) => p.organization_id === o.id);
            const real = members.filter((p) => !p.demo_batch);
            return {
                id: o.id,
                name: o.name,
                created_at: o.created_at ?? null,
                people: real.length,
                demo: members.length - real.length,
                contact: (real.find((p) => p.role === 'Head Admin') ?? real[0])?.email ?? null,
            };
        }),
    list_member_requests: () => db.member_requests_view,
    // Requests inbox: approve / decline (role requests switch the person's role on approve).
    review_member_request: (args) => {
        const r = mustFind('member_requests_view', args.p_id);
        if (r.status !== 'pending') throw new Error('This request was already decided.');
        if (args.p_approve && r.kind === 'role' && r.user_id) {
            const p = db.profiles.find((x) => x.id === r.user_id);
            if (p) p.org_role_id = r.org_role_id;
            r.current_role_name = r.role_name;
        }
        Object.assign(r, { status: args.p_approve ? 'approved' : 'declined', review_note: args.p_note ?? null, reviewer_name: nameOf(meId()), reviewed_at: nowIso() });
        return done(null);
    },
    submit_member_request: (args) => {
        const me = currentProfile();
        const role = db.org_roles?.find((r) => r.id === args.p_org_role);
        const row: Row = {
            id: crypto.randomUUID(), organization_id: me?.organization_id, user_id: args.p_anonymous ? null : meId(),
            person_name: args.p_anonymous ? null : nameOf(meId()), kind: args.p_kind, subject: args.p_subject ?? null, body: args.p_body ?? null,
            org_role_id: args.p_org_role ?? null, role_name: role?.name ?? null, role_color: role?.color ?? null, current_role_name: null,
            anonymous: !!args.p_anonymous, status: 'pending', review_note: null, reviewer_name: null, reviewed_at: null, created_at: nowIso(), mine: true, can_review: true,
        };
        db.member_requests_view.unshift(row);
        return done(row.id);
    },
    cancel_member_request: (args) => {
        db.member_requests_view = db.member_requests_view.filter((r) => r.id !== args.p_id);
        return done(null);
    },
    // Name changes: approve writes the new name onto the profile.
    review_name_change_request: (args) => {
        const r = mustFind('name_change_requests', args.p_id);
        if (r.status !== 'pending') throw new Error('This request was already decided.');
        if (args.p_approve) {
            const p = db.profiles.find((x) => x.id === r.user_id);
            if (p) Object.assign(p, { first_name: r.requested_first_name, last_name: r.requested_last_name });
        }
        // 'rejected' here, 'declined' for every other request — as in the real tables.
        Object.assign(r, { status: args.p_approve ? 'approved' : 'rejected', review_note: args.p_review_note ?? null, reviewed_at: nowIso() });
        return done(null);
    },
    request_name_change: (args) => {
        const me = currentProfile();
        db.name_change_requests = db.name_change_requests.filter((r) => !(r.user_id === meId() && r.status === 'pending'));
        db.name_change_requests.unshift({
            id: crypto.randomUUID(), user_id: meId(), organization_id: me?.organization_id, current_first_name: me?.first_name ?? null, current_last_name: me?.last_name ?? null,
            requested_first_name: args.p_first_name, requested_last_name: args.p_last_name, note: args.p_note ?? null, review_note: null, status: 'pending', reviewed_at: null, created_at: nowIso(),
        });
        return done(null);
    },
    cancel_name_change_request: (args) => {
        db.name_change_requests = db.name_change_requests.filter((r) => r.id !== args.p_id);
        return done(null);
    },
    // Shift swaps: offer → take → review (approve hands the rota shift to the taker).
    offer_shift_swap: (args) => {
        const sh = mustFind('scheduled_shifts', args.p_shift);
        const row: Row = { id: crypto.randomUUID(), organization_id: sh.organization_id, shift_id: sh.id, from_user: meId(), to_user: args.p_to_user ?? null, taker_id: null, status: 'open', note: args.p_note ?? null, review_note: null, reviewed_at: null, created_at: nowIso(), updated_at: nowIso() };
        db.shift_swaps.unshift(row);
        return done(row.id);
    },
    take_shift_swap: (args) => {
        const sw = mustFind('shift_swaps', args.p_id);
        if (sw.status !== 'open') throw new Error('This swap is no longer open.');
        Object.assign(sw, { status: 'taken', taker_id: meId(), updated_at: nowIso() });
        return done(null);
    },
    withdraw_shift_swap: (args) => {
        const sw = mustFind('shift_swaps', args.p_id);
        Object.assign(sw, { status: 'withdrawn', updated_at: nowIso() });
        return done(null);
    },
    review_shift_swap: (args) => {
        const sw = mustFind('shift_swaps', args.p_id);
        if (sw.status !== 'taken') throw new Error('This swap is no longer waiting for a decision.');
        if (args.p_approve) {
            const sh = db.scheduled_shifts.find((x) => x.id === sw.shift_id);
            if (sh) sh.user_id = sw.taker_id;
        }
        Object.assign(sw, { status: args.p_approve ? 'approved' : 'declined', review_note: args.p_note ?? null, reviewed_at: nowIso(), updated_at: nowIso() });
        return done(null);
    },
    // Rota: publish the drafts in a range.
    publish_schedule: (args) => {
        const from = Date.parse(String(args.p_from));
        const to = Date.parse(String(args.p_to));
        for (const s of db.scheduled_shifts) {
            const t = Date.parse(String(s.starts_at));
            if (args.p_location_id && s.location_id !== args.p_location_id) continue;
            if (args.p_unassigned && s.location_id) continue;
            if (!s.published && t >= from && t < to) Object.assign(s, { published: true, published_at: nowIso() });
        }
        return done(null);
    },
    // Rota read log (§ 84 ZP): who confirmed reading a month's published rota.
    rota_read_status: (args) => {
        const month = String(args.p_month).slice(0, 7);
        const onlyMe = !!args.p_only_me || !rotaReader();
        return rotaStatus(month)
            .filter((r) => !onlyMe || r.user_id === meId())
            .sort((a, b) => String(a.member_name).localeCompare(String(b.member_name), 'cs'));
    },
    acknowledge_rota: (args) => {
        const month = String(args.p_month).slice(0, 7);
        const mine = rotaStatus(month).find((r) => r.user_id === meId());
        if (!mine) throw new Error('ROTA_NOTHING_TO_ACKNOWLEDGE');
        if (!db.rota_acknowledgements) db.rota_acknowledgements = [];
        db.rota_acknowledgements = db.rota_acknowledgements.filter((a) => !(a.user_id === meId() && a.month_start === `${month}-01`));
        const at = nowIso();
        db.rota_acknowledgements.push({ organization_id: currentProfile()?.organization_id, user_id: meId(), month_start: `${month}-01`, acknowledged_at: at, published_version: mine.last_change_at });
        return done(at);
    },
    remind_rota_ack: (args) => rotaStatus(String(args.p_month).slice(0, 7)).filter((r) => r.user_id !== meId() && (!r.acknowledged_at || r.stale)).length,
    // Timesheets: manager edits of clock records.
    admin_create_shift: (args) => {
        assertEndNotInFuture(args.p_ended_at);
        const p = db.profiles.find((x) => x.id === args.p_user_id);
        db.shifts.unshift({
            id: crypto.randomUUID(), user_id: args.p_user_id, organization_id: p?.organization_id, location_id: args.p_location_id,
            started_at: args.p_started_at, ended_at: args.p_ended_at, role: args.p_role ?? null, previous_location_id: null, created_at: nowIso(),
        });
        return done(null);
    },
    admin_update_shift: (args) => {
        assertEndNotInFuture(args.p_ended_at);
        const sh = mustFind('shifts', args.p_shift_id);
        Object.assign(sh, { started_at: args.p_started_at, ended_at: args.p_ended_at, location_id: args.p_location_id });
        return done(null);
    },
    admin_delete_shift: (args) => {
        db.shifts = db.shifts.filter((x) => x.id !== args.p_shift_id);
        return done(null);
    },
    // Venue network (clock-in on the venue Wi-Fi). The browser has no "request IP",
    // so "the network I'm on now" is a made-up documentation-range address; the
    // clock-in check itself isn't simulated (status = not checked).
    location_network_add: (args) => {
        const nets = (db.location_networks ??= []).filter((n) => n.location_id === args.p_location_id);
        const network = venueNetworkOf(`198.51.100.${10 + nets.length}`)!;
        const same = nets.find((n) => n.network === network);
        if (same) return done(same);
        if (nets.length >= 3) throw new Error('VENUE_NETWORK_LIMIT: A location can have at most 3 networks.');
        const loc = mustFind('locations', args.p_location_id);
        const label = String(args.p_label ?? '').trim().slice(0, 40) || null;
        const row: Row = { id: crypto.randomUUID(), organization_id: loc.organization_id, location_id: loc.id, network, label, created_by: meId(), created_at: nowIso() };
        db.location_networks.push(row);
        return done(row);
    },
    location_network_remove: (args) => {
        const row = (db.location_networks ?? []).find((n) => n.id === args.p_id);
        if (!row) return null;
        db.location_networks = db.location_networks.filter((n) => n.id !== args.p_id);
        if (!db.location_networks.some((n) => n.location_id === row.location_id)) {
            const s = db.location_settings.find((x) => x.location_id === row.location_id);
            if (s) s.network_check = false;
        }
        return done(null);
    },
    location_network_set_check: (args) => {
        const on = !!args.p_enabled;
        if (on && !(db.location_networks ?? []).some((n) => n.location_id === args.p_location_id)) {
            throw new Error('VENUE_NETWORK_NONE: Save the venue network first.');
        }
        const loc = mustFind('locations', args.p_location_id);
        const s = db.location_settings.find((x) => x.location_id === loc.id);
        if (s) Object.assign(s, { network_check: on, updated_at: nowIso() });
        else db.location_settings.push({ location_id: loc.id, organization_id: loc.organization_id, open_time: null, close_time: null, timezone: 'Europe/Prague', break_minutes: 0, network_check: on, updated_at: nowIso() });
        return done(null);
    },
    location_network_set_exemptions: (args) => {
        const loc = mustFind('locations', args.p_location_id);
        const ids = new Set((args.p_user_ids as string[] | null) ?? []);
        const keep = (db.location_network_exemptions ??= []).filter((e) => e.location_id !== loc.id || ids.has(e.user_id as string));
        const have = new Set(keep.filter((e) => e.location_id === loc.id).map((e) => e.user_id));
        for (const uid of ids) {
            const p = db.profiles.find((x) => x.id === uid);
            if (p && p.organization_id === loc.organization_id && !have.has(uid)) {
                keep.push({ location_id: loc.id, user_id: uid, organization_id: loc.organization_id, created_by: meId(), created_at: nowIso() });
            }
        }
        db.location_network_exemptions = keep;
        return done(null);
    },
    venue_network_status: () => null,
    org_usage: () => ({
        members: db.profiles.length,
        locations: db.locations.filter((l) => !l.archived_at).length,
    }),
    org_plan: () => 'business',
    // `--billing beta`: the free beta is on.
    billing_free_beta: () => {
        try {
            return localStorage.getItem('demo-billing') === 'beta';
        } catch {
            return false;
        }
    },
    // Settings → Calendar: a fixed demo feed token.
    calendar_feed_token: () => 'd3m0'.replace(/[^a-f0-9]/g, '0').padEnd(64, 'a'),
    log_members_imported: () => null,
    // Osobní číslo (payroll export): keep it in the in-memory table so a refetch sees it.
    set_member_personal_number: (args) => {
        if (!db.member_payroll) db.member_payroll = [];
        const user = String(args.p_user);
        const value = typeof args.p_number === 'string' ? args.p_number.trim() : '';
        db.member_payroll = db.member_payroll.filter((r) => r.user_id !== user);
        if (value) db.member_payroll.push({ user_id: user, personal_number: value });
        return null;
    },
    // Contract type (HPP / DPP / DPČ): every profile, HPP without a member_leave row.
    member_contract_types: () =>
        db.profiles
            .filter((p) => p.role !== 'Superadmin')
            .map((p) => ({ user_id: p.id, contract_type: (db.member_leave ?? []).find((m) => m.user_id === p.id)?.contract_type ?? 'hpp' })),
    set_member_contract: (args) => {
        if (!['hpp', 'dpp', 'dpc'].includes(String(args.p_type))) throw new Error('CONTRACT_TYPE_INVALID');
        if (!db.member_leave) db.member_leave = [];
        const row = db.member_leave.find((m) => m.user_id === args.p_user);
        if (row) row.contract_type = args.p_type;
        else db.member_leave.push({ user_id: args.p_user, organization_id: profileById(String(args.p_user))?.organization_id, weekly_hours: null, vacation_hours: null, contract_type: args.p_type });
        return done(null);
    },
    // Leave settings (Team → Leave): keep the edit so a refetch shows it.
    set_org_leave_settings: (args) => {
        const s = db.org_leave_settings?.[0];
        if (s) {
            Object.assign(s, { enabled_kinds: args.p_enabled_kinds, weekly_hours: args.p_weekly_hours, vacation_weeks: args.p_vacation_weeks, holiday_comp_time: args.p_holiday_comp_time });
            if (typeof args.p_working_time_account === 'boolean') s.working_time_account = args.p_working_time_account;
        }
        return done(null);
    },
    // Demo data: the harness already is demo data — adding / removing is a no-op.
    seed_demo_data: () => ({ batch: 'demo-batch-0001', people: 8, locations: 2 }),
    clear_demo_data: () => ({ people: 8, locations_kept: 0 }),
    // --- Kiosk: managers ---
    kiosk_create: (args) => {
        const loc = mustFind('locations', args.p_location);
        const code = pairCode();
        const expires = new Date(Date.now() + 10 * 60_000).toISOString();
        const d: Row = {
            id: crypto.randomUUID(), organization_id: loc.organization_id, location_id: loc.id,
            label: String(args.p_label ?? '').trim() || loc.name, code, code_expires_at: expires, token: null, paired_at: null,
            last_seen_at: null, show_board: true, revoked_at: null, created_at: nowIso(), created_by: meId(), fails: {},
        };
        kioskTable().push(d);
        return done({ id: d.id, code, expires_at: expires });
    },
    kiosk_new_code: (args) => {
        const d = kioskTable().find((x) => x.id === args.p_device && !x.paired_at && !x.revoked_at);
        if (!d) throw new Error('Device not found.');
        d.code = pairCode();
        d.code_expires_at = new Date(Date.now() + 10 * 60_000).toISOString();
        return done({ id: d.id, code: d.code, expires_at: d.code_expires_at });
    },
    kiosk_devices_list: (args) =>
        kioskRows(currentProfile()?.organization_id)
            .filter((d) => !args.p_location || d.location_id === args.p_location)
            .map((d) => ({
                id: d.id, location_id: d.location_id, location_name: db.locations.find((l) => l.id === d.location_id)?.name ?? '',
                label: d.label, created_at: d.created_at, created_by_name: nameOf(d.created_by), paired_at: d.paired_at,
                last_seen_at: d.last_seen_at, code_expires_at: d.paired_at ? null : d.code_expires_at, show_board: d.show_board !== false,
                last_seen_on_site: null, last_off_site_at: null, // the demo has no venue network
                board_scope: d.board_scope === 'organization' ? 'organization' : 'location',
            }))
            .reverse(),
    kiosk_set_board_scope: (args) => {
        const d = kioskTable().find((x) => x.id === args.p_device);
        if (!d) throw new Error('Device not found.');
        if (args.p_scope !== 'location' && args.p_scope !== 'organization') throw new Error('Unknown board scope.');
        d.board_scope = args.p_scope;
        return done(null);
    },
    kiosk_set_show_board: (args) => {
        const d = kioskTable().find((x) => x.id === args.p_device);
        if (!d) throw new Error('Device not found.');
        d.show_board = args.p_on !== false;
        return done(null);
    },
    kiosk_revoke: (args) => {
        const d = kioskTable().find((x) => x.id === args.p_device);
        if (d) Object.assign(d, { revoked_at: nowIso(), code: null });
        return done(null);
    },
    // --- Kiosk: members' PIN ---
    kiosk_pin_status: (args) => kioskPins().some((r) => r.user_id === args.p_user),
    // Home's "Set your kiosk PIN" line (20261215190000): no PIN + a paired tablet at a
    // live location where I'd appear (its roster, or everybody when it has none). The
    // demo is always on a plan with the kiosk; the app gates Free itself.
    kiosk_pin_needed: () => {
        const me = currentProfile();
        if (!me || me.role === 'Superadmin' || kioskPins().some((r) => r.user_id === me.id)) return false;
        return kioskRows(me.organization_id).some((d) => {
            const loc = db.locations.find((l) => l.id === d.location_id);
            if (!d.paired_at || !loc || loc.archived_at) return false;
            const roster = db.location_roster.filter((r) => r.location_id === d.location_id);
            return roster.length === 0 || roster.some((r) => r.user_id === me.id);
        });
    },
    set_kiosk_pin: (args) => {
        if (!/^[0-9]{4,6}$/.test(String(args.p_pin ?? ''))) throw new Error('The PIN must be 4 to 6 digits.');
        db.member_kiosk_pin = kioskPins().filter((r) => r.user_id !== meId());
        db.member_kiosk_pin.push({ user_id: meId(), pin: String(args.p_pin) });
        return done(null);
    },
    clear_kiosk_pin: (args) => {
        db.member_kiosk_pin = kioskPins().filter((r) => r.user_id !== args.p_user);
        return done(null);
    },
    // --- Kiosk: the tablet (anon) ---
    kiosk_pair: (args) => {
        const code = String(args.p_code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length !== 8) return { ok: false, error: 'invalid' };
        let d = kioskTable().find((x) => x.code === code && !x.revoked_at && !x.paired_at);
        if (!d) {
            const loc = db.locations.find((l) => !l.archived_at);
            if (!loc) return { ok: false, error: 'invalid' };
            d = { id: crypto.randomUUID(), organization_id: loc.organization_id, location_id: loc.id, label: 'Demo', show_board: true, board_scope: 'organization', revoked_at: null, created_at: nowIso(), fails: {} };
            kioskTable().push(d);
        }
        const token = hex(32);
        Object.assign(d, { token, paired_at: nowIso(), last_seen_at: nowIso(), code: null, code_expires_at: null });
        return done({ ok: true, token, label: d.label, location: db.locations.find((l) => l.id === d!.location_id)?.name ?? null });
    },
    kiosk_info: (args) => {
        const d = kioskDevice(args.p_token);
        if (!d) return { ok: false, error: 'unpaired' };
        const loc = db.locations.find((l) => l.id === d.location_id);
        const pins = new Set(kioskPins().map((r) => r.user_id));
        const roster = new Set(db.location_roster.filter((r) => r.location_id === d.location_id).map((r) => r.user_id));
        const members = db.profiles
            .filter((p) => p.organization_id === d.organization_id && p.role !== 'Superadmin' && (roster.size === 0 || roster.has(p.id)))
            .map((p) => ({ id: p.id, name: kioskName(p), has_pin: pins.has(p.id), avatar: ((p as Row).avatar_path as string | null) ?? null }))
            .sort((a, b) => a.name.localeCompare(b.name, 'cs'));
        return done({
            ok: true,
            device: { id: d.id, label: d.label, show_board: d.show_board !== false },
            location: { id: loc?.id, name: loc?.name ?? '' },
            organization: db.organizations.find((o) => o.id === d.organization_id)?.name ?? null,
            members,
        });
    },
    kiosk_board: (args) => {
        const d = kioskDevice(args.p_token);
        if (!d) return { ok: false, error: 'unpaired' };
        if (d.show_board === false) return { ok: true, show_board: false };
        const dayStart = new Date();
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = dayStart.getTime() + 86_400_000;
        const scope = d.board_scope === 'organization' ? 'organization' : 'location';
        const section = (loc: Row) => {
            const present = db.shifts
                .filter((s) => s.location_id === loc.id && !s.ended_at)
                .map((s) => {
                    const p = db.profiles.find((x) => x.id === s.user_id);
                    return { id: s.user_id, name: p ? kioskName(p) : '?', since: s.started_at };
                });
            const today = db.scheduled_shifts
                .filter((ss) => ss.location_id === loc.id && ss.published && Date.parse(String(ss.starts_at)) >= dayStart.getTime() && Date.parse(String(ss.starts_at)) < dayEnd)
                .map((ss) => {
                    const p = db.profiles.find((x) => x.id === ss.user_id);
                    const start = Date.parse(String(ss.starts_at));
                    const arrived = db.shifts.find(
                        (s) => s.user_id === ss.user_id && Date.parse(String(s.started_at)) >= start - 3 * 3_600_000 && Date.parse(String(s.started_at)) < Date.parse(String(ss.ends_at)),
                    );
                    return {
                        user_id: ss.user_id, name: p ? kioskName(p) : '?', starts_at: ss.starts_at, ends_at: ss.ends_at,
                        arrived_at: arrived?.started_at ?? null,
                        status: arrived ? 'arrived' : Date.now() >= start + 5 * 60_000 ? 'late' : 'upcoming',
                    };
                })
                .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
            return { id: loc.id, name: loc.name, own: loc.id === d.location_id, present, today };
        };
        const locations = db.locations
            .filter((l) => l.organization_id === d.organization_id && (l.id === d.location_id || (scope === 'organization' && !l.archived_at)))
            .map(section)
            .sort((a, b) => Number(b.own) - Number(a.own) || String(a.name).localeCompare(String(b.name), 'cs'));
        const own = locations.find((l) => l.own);
        return {
            ok: true, show_board: true, scope,
            present: (own?.present ?? []).map((x) => ({ id: x.id, since: x.since })),
            today: own?.today ?? [],
            locations,
        };
    },
    kiosk_clock: (args) => {
        const d = kioskDevice(args.p_token);
        if (!d) return { ok: false, error: 'unpaired' };
        const p = db.profiles.find((x) => x.id === args.p_user && x.organization_id === d.organization_id);
        if (!p) return { ok: false, error: 'not_member' };
        const fails = (d.fails ??= {}) as Record<string, { n: number; until?: number }>;
        const f = (fails[String(p.id)] ??= { n: 0 });
        if (f.until && f.until > Date.now()) return { ok: false, error: 'locked', locked_until: new Date(f.until).toISOString() };
        const pin = kioskPins().find((r) => r.user_id === p.id)?.pin;
        if (!pin || pin !== args.p_pin) {
            f.n += 1;
            if (f.n >= 5) {
                f.until = Date.now() + 15 * 60_000;
                f.n = 0;
                return done({ ok: false, error: 'locked', locked_until: new Date(f.until).toISOString() });
            }
            return done({ ok: false, error: 'wrong_pin' });
        }
        f.n = 0;
        const now = nowIso();
        const first = String(p.first_name ?? '').trim() || kioskName(p);
        const open = db.shifts.find((s) => s.user_id === p.id && !s.ended_at);
        if (open && Date.parse(String(open.started_at)) > Date.now() - 60_000) {
            return { ok: false, error: 'too_soon', started_at: open.started_at, name: first };
        }
        // A tap right after clocking out (lost answer) doesn't start a new shift (20261222160000).
        const justOut = !open && db.shifts.find((s) => s.user_id === p.id && s.ended_at && Date.parse(String(s.ended_at)) > Date.parse(now) - 60_000);
        if (justOut) return { ok: false, error: 'just_out', ended_at: justOut.ended_at, name: first };
        if (open) {
            open.ended_at = now;
            const worked = Math.floor((Date.parse(now) - Date.parse(String(open.started_at))) / 60_000);
            return done({ ok: true, action: 'out', name: first, at: now, started_at: open.started_at, worked_minutes: worked });
        }
        db.shifts.unshift({
            id: crypto.randomUUID(), user_id: p.id, organization_id: d.organization_id, location_id: d.location_id, started_at: now, ended_at: null,
            role: p.role ?? null, previous_location_id: null, created_at: now, clock_source: 'kiosk', kiosk_device_id: d.id,
        });
        return done({ ok: true, action: 'in', name: first, at: now, started_at: now, worked_minutes: null });
    },
    // Owner analytics: derived from the demo rota (see ./analytics.ts).
    org_analytics: (args: Row) => fakeOrgAnalytics(db, args),
    // Rota labour-law warnings: hours clocked this year by ISO week (see ./hoursYtd.ts).
    member_hours_ytd: (args: Row) => fakeHoursYtd(db, args),
    // Announcements: audience size while composing, reach per card, who read it.
    announcement_audience_size: (args: Row) => {
        const loc = args.p_location as string | null;
        // Everyone but the author (p_author when editing someone else's notice, else the caller).
        return loc ? new Set(db.location_roster.filter((r) => r.location_id === loc).map((r) => r.user_id)).size : db.profiles.length - 1;
    },
    // Leave balances: entitlement from weekly hours, used = approved vacation (+ a demo history), náhradní volno for holiday work.
    // DPP / DPČ: the real formula (agreementVacationHours, mirrors the SQL) over the hours worked this
    // year — clocked shifts + demo_worked_hours — on the fictitious 20 h week (migration 20261215140000).
    leave_balances: (args: Row) =>
        db.profiles
            .filter((p) => p.role !== 'Superadmin')
            .map((p, i) => {
                const mine = (kind: string, status: string) =>
                    db.time_off.filter((t) => t.user_id === p.id && t.kind === kind && t.status === status).reduce((a, t) => a + Number(t.hours ?? 0), 0);
                const ml = (db.member_leave ?? []).find((m) => m.user_id === p.id);
                const contract = String(ml?.contract_type ?? 'hpp');
                const agreement = contract === 'dpp' || contract === 'dpc';
                const year = Number(args.p_year) || new Date().getFullYear();
                const clocked = db.shifts
                    .filter((s) => s.user_id === p.id && s.ended_at && new Date(String(s.started_at)).getFullYear() === year)
                    .reduce((a, s) => {
                        const gross = (Date.parse(String(s.ended_at)) - Date.parse(String(s.started_at))) / 3_600_000;
                        return a + Math.max(0, gross - Math.floor((gross - 0.0001) / 6) * 0.5);
                    }, 0);
                const history = year === new Date().getFullYear() ? Number((db.demo_worked_hours ?? []).find((w) => w.user_id === p.id)?.hours ?? 0) : 0;
                const worked = Math.round((clocked + history) * 100) / 100;
                const weeks = Number(db.org_leave_settings?.[0]?.vacation_weeks ?? 4);
                const custom = ml?.vacation_hours != null ? Number(ml.vacation_hours) : null;
                const weekly = ml?.weekly_hours != null ? Number(ml.weekly_hours) : agreement ? AGREEMENT_VACATION_WEEKLY_HOURS : i % 4 === 3 ? 30 : 40;
                const entitlement = custom ?? (agreement ? agreementVacationHours(worked, weeks) : weekly * weeks);
                const notYet = custom == null && agreement && worked < AGREEMENT_VACATION_MIN_WORKED_HOURS;
                // Agreement people get a small history only once they have vacation to take.
                const history_used = agreement ? (entitlement >= 8 ? 4 : 0) : [24, 0, 56, 16, 8, 40, 0, 32][i % 8];
                const used = mine('vacation', 'approved') + history_used;
                const adjust = !agreement && i === 2 ? 16 : 0;
                const earned = [8, 16, 0, 8, 0, 11.5, 0, 8][i % 8];
                const compUsed = mine('comp_time', 'approved');
                return {
                    user_id: p.id,
                    name: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username,
                    weekly_hours: weekly,
                    vacation_entitlement: entitlement,
                    vacation_custom: custom != null,
                    vacation_adjust: adjust,
                    vacation_used: used,
                    vacation_pending: mine('vacation', 'pending'),
                    vacation_left: entitlement + adjust - used,
                    comp_earned: earned,
                    comp_adjust: 0,
                    comp_used: compUsed,
                    comp_pending: mine('comp_time', 'pending'),
                    comp_left: earned - compUsed,
                    contract_type: contract,
                    worked_hours_ytd: worked,
                    vacation_status: custom != null ? 'custom' : notYet ? 'agreement_not_yet_eligible' : agreement ? 'agreement' : 'standard',
                    vacation_hours_missing: notYet ? agreementHoursMissing(worked) : 0,
                };
            })
            .sort((a, b) => String(a.name).localeCompare(String(b.name), 'cs')),
    announcement_reach: (args: Row) =>
        ((args.p_ids as string[]) ?? []).map((aid) => {
            const a = db.announcements.find((x) => x.id === aid);
            const audience = a?.location_id
                ? new Set(db.location_roster.filter((r) => r.location_id === a.location_id).map((r) => r.user_id)).size
                : db.profiles.length - 1;
            // Demo: most of the team has read the older notices, about half the newest one.
            const readers = Math.max(0, Math.round(audience * (aid === db.announcements[1]?.id ? 0.45 : 0.8)));
            return { announcement_id: aid, readers, audience };
        }),
    announcement_readers: (args: Row) => {
        const a = db.announcements.find((x) => x.id === args.p_id);
        const people = db.profiles.filter((p) => p.id !== a?.author_id).slice(0, 8);
        return people.map((p, i) => ({
            user_id: p.id,
            name: [p.first_name, p.last_name].filter(Boolean).join(' '),
            read_at: i % 3 === 2 ? null : String(a?.created_at ?? ''),
        }));
    },
};

// --- Auth -----------------------------------------------------------------------
// Screenshots: no `demo-auth` key → always signed in as the demo owner.
// E2E (tests in e2e/): `localStorage['demo-auth']` holds who is signed in — a
// profile id, or 'none' when signed out — and sign-in / sign-up / invite go
// through the fake auth below. Mutations then persist across reloads of the tab
// (sessionStorage), like a real backend would keep them.
const authUserFor = (p: Row) => ({
    id: p.id as string,
    aud: 'authenticated',
    role: 'authenticated',
    email: p.email as string,
    app_metadata: { provider: 'email' },
    user_metadata: { first_name: p.first_name ?? null, last_name: p.last_name ?? null },
    created_at: '2026-03-02T09:00:00.000Z',
});
const sessionFor = (p: Row) => ({
    access_token: `demo-access-token:${p.id}`,
    refresh_token: 'demo-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: authUserFor(p),
});
const ok = (data: unknown = {}) => Promise.resolve({ data, error: null });
const fail = (message: string, code: string, status = 400) =>
    Promise.resolve({ data: { user: null, session: null }, error: { name: 'AuthApiError', message, code, status } });

const profileById = (uid: string | null) => (uid ? (db.profiles.find((p) => p.id === uid) ?? null) : null);
const currentProfile = (): Row | null => (e2e ? profileById(e2eAuth === 'none' ? null : e2eAuth) : profileById(DEMO_USER_ID));
const currentSession = () => {
    const p = currentProfile();
    return p ? sessionFor(p) : null;
};

type AuthListener = (event: string, s: unknown) => void;
const listeners = new Set<AuthListener>();
function signInAs(p: Row | null, event: 'SIGNED_IN' | 'SIGNED_OUT') {
    e2eAuth = p ? (p.id as string) : 'none';
    try {
        localStorage.setItem(E2E_AUTH_KEY, e2eAuth);
    } catch {
        /* storage off */
    }
    const s = currentSession();
    setTimeout(() => listeners.forEach((cb) => cb(event, s)), 0);
    return s;
}

const findByLogin = (login: string) =>
    db.profiles.find((p) => String(p.email).toLowerCase() === login.toLowerCase() || String(p.username).toLowerCase() === login.toLowerCase()) ?? null;

/** Invites sent in this browser (token → who), so the "email link" works after a reload. */
const INVITES_KEY = E2E_INVITES_KEY;
type Invite = { email: string; first_name: string | null; last_name: string | null; role: string; org_role_id: string | null; organization_id: string };
const readInvites = (): Record<string, Invite> => {
    try {
        return JSON.parse(localStorage.getItem(INVITES_KEY) ?? '{}');
    } catch {
        return {};
    }
};

const authImpl: Record<string, unknown> = {
    getSession: () => ok({ session: currentSession() }),
    getUser: () => {
        const p = currentProfile();
        return ok({ user: p ? authUserFor(p) : null });
    },
    onAuthStateChange: (cb: AuthListener) => {
        listeners.add(cb);
        setTimeout(() => cb('INITIAL_SESSION', currentSession()), 0);
        return { data: { subscription: { id: 'demo', unsubscribe: () => listeners.delete(cb) } } };
    },
    signOut: () => {
        if (e2e) signInAs(null, 'SIGNED_OUT');
        // Demo: "log out" means leaving it — back to the landing page; the data goes with the tab.
        if (DEMO) setTimeout(() => window.location.assign('/'), 0);
        return ok();
    },
    signInWithPassword: ({ email, password }: { email: string; password: string }) => {
        if (!e2e) return ok({ session: currentSession(), user: currentSession()?.user });
        const p = findByLogin(email);
        if (!p || password !== E2E_PASSWORD) return fail('Invalid login credentials', 'invalid_credentials');
        const s = signInAs(p, 'SIGNED_IN');
        return ok({ session: s, user: s?.user });
    },
    setSession: ({ access_token }: { access_token: string }) => {
        const p = profileById(access_token.replace(/^demo-access-token:/, ''));
        if (!p) return fail('Invalid token', 'bad_jwt', 401);
        const s = e2e ? signInAs(p, 'SIGNED_IN') : sessionFor(p);
        return ok({ session: s, user: s?.user });
    },
    signUp: ({ email, options }: { email: string; password: string; options?: { data?: Row } }) => {
        record('auth.signUp', { email, data: options?.data ?? {} });
        if (findByLogin(email)) return fail('User already registered', 'user_already_exists', 422);
        // Like production: email confirmation is on, so no session yet.
        return ok({ user: { id: uuid(), email, user_metadata: options?.data ?? {} }, session: null });
    },
    resend: (args: Row) => {
        record('auth.resend', args);
        return ok();
    },
    resetPasswordForEmail: (email: string) => {
        record('auth.resetPasswordForEmail', { email });
        return ok();
    },
    verifyOtp: ({ token_hash, type }: { token_hash: string; type: string }) => {
        const inv = type === 'invite' ? readInvites()[token_hash] : undefined;
        if (!e2e || !inv) return fail('Email link is invalid or has expired', 'otp_expired', 403);
        let p = findByLogin(inv.email);
        if (!p) {
            p = {
                id: uuid(),
                username: inv.email.split('@')[0].replace(/[^a-z0-9._-]/gi, '').toLowerCase(),
                first_name: inv.first_name,
                last_name: inv.last_name,
                email: inv.email,
                role: inv.role,
                organization_id: inv.organization_id,
                username_changed_at: null,
                manager_id: null,
                org_role_id: inv.org_role_id,
                created_at: new Date().toISOString(),
            };
            db.profiles.push(p);
            persist();
        }
        const s = signInAs(p, 'SIGNED_IN');
        return ok({ session: s, user: s?.user });
    },
    updateUser: (attrs: Row) => {
        record('auth.updateUser', { ...attrs, password: attrs.password ? '***' : undefined });
        const p = currentProfile();
        return p ? ok({ user: authUserFor(p) }) : fail('Auth session missing!', 'session_not_found', 401);
    },
};
const auth = new Proxy(authImpl, {
    get: (target, key: string) => target[key] ?? (() => ok({ session: currentSession(), user: currentSession()?.user ?? null })),
});

// --- Telegram Mini App (/tg) --------------------------------------------------------
// Mirrors supabase/functions/telegram-app for the demo: the demo person "opened it
// from Telegram". Same shapes as the function; no clock-in (product rule).
/** Who "opened it from Telegram": the signed-in profile (e2e picks one with signIn), else the demo person. */
const tgProfile = (): Row | null => currentProfile() ?? profileById(DEMO_USER_ID) ?? db.profiles[0] ?? null;
const tgMe = () => String(tgProfile()?.id ?? DEMO_USER_ID);
const TG_RANK: Record<string, number> = { Employee: 0, Supervisor: 10, Manager: 20, Admin: 30, 'Head Admin': 40, Owner: 50, Superadmin: 60 };
const tgRank = () => TG_RANK[String(tgProfile()?.role ?? 'Employee')] ?? 0;
const tgDayBounds = (offsetDays = 0) => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() + offsetDays);
    return from;
};
const tgNet = (rows: { a: string; b: string | null }[]) =>
    Math.round(
        rows.reduce((sum, r) => {
            const h = ((r.b ? Date.parse(r.b) : Date.now()) - Date.parse(r.a)) / 3_600_000;
            return sum + Math.max(0, h > 6 ? h - 0.5 : h);
        }, 0) * 10,
    ) / 10;
/** The demo's UI language (what the Mini App would get as the bot's language). */
const demoLanguage = () => readStorage(() => localStorage, 'language') ?? 'cs';
const locNameOf = (id: unknown) => (db.locations.find((l) => l.id === id)?.name as string | undefined) ?? null;

function tgAppHome(): Row {
    const me = tgMe();
    const org = tgProfile()?.organization_id;
    const now = Date.now();
    const in14 = tgDayBounds(14).getTime();
    const todayFrom = tgDayBounds(0).getTime();
    const todayTo = tgDayBounds(1).getTime();
    const monthFrom = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const monthTo = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).getTime();
    const published = db.scheduled_shifts.filter((s) => s.organization_id === org && s.published !== false);
    const confirmed = new Set(((db.shift_confirmations ?? []) as Row[]).map((c) => c.scheduled_shift_id));
    const slot = (s: Row) => ({ starts_at: s.starts_at as string, ends_at: s.ends_at as string, all_day: !!s.all_day, location: locNameOf(s.location_id) });
    const today = published
        .filter((s) => Date.parse(s.starts_at as string) < todayTo && Date.parse(s.ends_at as string) > todayFrom)
        .sort((a, b) => cmp(a.starts_at, b.starts_at));
    const mine = today.filter((s) => s.user_id === me);
    const myLocs = new Set(mine.map((s) => s.location_id));
    const team = today.filter((s) => s.user_id !== me && myLocs.has(s.location_id)).map((s) => ({ name: nameOf(s.user_id) ?? '—', ...slot(s) }));
    const inMonth = (iso: unknown) => Date.parse(String(iso)) >= monthFrom && Date.parse(String(iso)) < monthTo;
    const worked = db.shifts.filter((s) => s.user_id === me && inMonth(s.started_at));
    const planned = published.filter((s) => s.user_id === me && inMonth(s.starts_at));
    const manager = tgRank() >= 20;
    const day = new Date().toISOString().slice(0, 10);
    const openRows = ((db.open_shifts ?? []) as Row[]).filter((o) => o.organization_id === org && !o.claimed_by && Date.parse(o.starts_at as string) > now);
    const pendingTimeOff = db.time_off.filter((t) => t.organization_id === org && t.status === 'pending' && t.user_id !== me);
    const pendingNames = db.name_change_requests.filter((n) => n.organization_id === org && n.status === 'pending' && n.user_id !== me);
    const takenSwaps = db.shift_swaps.filter((w) => w.organization_id === org && w.status === 'taken' && w.from_user !== me && w.taker_id !== me);
    const canReview = tgRank() >= 30;
    const requests = canReview
        ? [
              ...pendingTimeOff.map((t) => ({ kind: 'timeoff', id: t.id, who: nameOf(t.user_id), type: t.kind, starts_on: t.starts_on, ends_on: t.ends_on })),
              ...pendingNames.map((n) => ({
                  kind: 'name',
                  id: n.id,
                  who: nameOf(n.user_id),
                  from: `${n.current_first_name} ${n.current_last_name}`,
                  to: `${n.requested_first_name} ${n.requested_last_name}`,
              })),
              ...takenSwaps.map((w) => {
                  const sh = db.scheduled_shifts.find((s) => s.id === w.shift_id);
                  return { kind: 'swap', id: w.id, who: nameOf(w.from_user), taker: nameOf(w.taker_id), ...(sh ? slot(sh) : {}) };
              }),
          ]
        : [];
    return {
        me: { first_name: tgProfile()?.first_name ?? null, language: demoLanguage(), can_review: canReview },
        shifts: published
            .filter((s) => s.user_id === me && Date.parse(s.ends_at as string) > now && Date.parse(s.starts_at as string) < in14)
            .sort((a, b) => cmp(a.starts_at, b.starts_at))
            .map((s) => ({ id: s.id, ...slot(s), confirmed: confirmed.has(s.id) })),
        today: { mine: mine.map(slot), team },
        hours: {
            month: new Date(monthFrom).toISOString(),
            worked: tgNet(worked.map((s) => ({ a: s.started_at as string, b: (s.ended_at as string | null) ?? null }))),
            worked_shifts: worked.length,
            planned: tgNet(planned.filter((s) => !s.all_day).map((s) => ({ a: s.starts_at as string, b: s.ends_at as string }))),
            planned_shifts: planned.length,
        },
        open: openRows
            .sort((a, b) => cmp(a.starts_at, b.starts_at))
            .slice(0, 10)
            .map((o) => ({
                id: o.id,
                starts_at: o.starts_at,
                ends_at: o.ends_at,
                role: o.role ?? null,
                note: o.note ?? null,
                location: locNameOf(o.location_id),
                busy: published.some((s) => s.user_id === me && cmp(s.starts_at, o.ends_at) < 0 && cmp(s.ends_at, o.starts_at) > 0),
            })),
        brief: manager
            ? {
                  day,
                  shifts: today.map((s) => ({ name: nameOf(s.user_id) ?? '—', ...slot(s) })),
                  away: db.time_off
                      .filter((t) => t.organization_id === org && t.status === 'approved' && (t.starts_on as string) <= day && day <= (t.ends_on as string))
                      .map((t) => ({ name: nameOf(t.user_id) ?? '—', kind: t.kind, until: t.ends_on })),
                  open: openRows
                      .filter((o) => Date.parse(o.starts_at as string) < todayTo)
                      .map((o) => ({ starts_at: o.starts_at, ends_at: o.ends_at, location: locNameOf(o.location_id), role: o.role ?? null })),
                  forgot: db.shifts
                      .filter((s) => s.organization_id === org && !s.ended_at && Date.parse(s.started_at as string) < todayFrom)
                      .map((s) => ({ name: nameOf(s.user_id) ?? '—', started_at: s.started_at })),
                  requests: canReview ? pendingTimeOff.length + pendingNames.length + takenSwaps.length : null,
              }
            : null,
        requests,
    };
}

function tgApp(body: Row): unknown {
    switch (body.op) {
        case 'home':
            return tgAppHome();
        case 'claim': {
            const o = ((db.open_shifts ?? []) as Row[]).find((x) => x.id === body.id);
            if (!o) return { result: 'not_found' };
            if (o.claimed_by === tgMe()) return { result: 'ok' };
            if (o.claimed_by) return { result: 'taken' };
            if (tgRank() >= 20) return { result: 'not_allowed' };
            Object.assign(o, { claimed_by: tgMe(), claimed_at: nowIso() });
            return done({ result: 'ok' });
        }
        case 'confirm': {
            const me = tgMe();
            const from = Date.parse(String(body.from));
            const to = Date.parse(String(body.to));
            const conf = (db.shift_confirmations ??= []) as Row[];
            const have = new Set(conf.map((c) => c.scheduled_shift_id));
            const rows = db.scheduled_shifts.filter(
                (s) => s.user_id === me && s.published !== false && Date.parse(s.starts_at as string) >= from && Date.parse(s.starts_at as string) < to && !have.has(s.id),
            );
            for (const s of rows) conf.push({ scheduled_shift_id: s.id, user_id: me, organization_id: s.organization_id, confirmed_at: nowIso() });
            return done({ result: 'ok', count: rows.length });
        }
        case 'decide': {
            if (tgRank() < 30) return { result: 'not_allowed' };
            const table = body.kind === 'timeoff' ? 'time_off' : body.kind === 'name' ? 'name_change_requests' : body.kind === 'swap' ? 'shift_swaps' : null;
            const row = table ? (db[table] ?? []).find((r) => r.id === body.id) : null;
            if (!row) return { result: 'not_found' };
            if (row.status !== 'pending' && row.status !== 'taken') return { result: 'already' };
            Object.assign(row, { status: body.approve ? 'approved' : body.kind === 'name' ? 'rejected' : 'declined', reviewed_at: nowIso() });
            return done({ result: 'ok' });
        }
        default:
            return { error: 'bad_request' };
    }
}

// --- Edge Functions ---------------------------------------------------------------
const functionsImpl: Record<string, (body: Row) => unknown> = {
    // Telegram Mini App backend (see tgApp above).
    'telegram-app': (body) => tgApp(body),
    // Kiosk photos: blob: links to what this tab uploaded (no Storage in the fake).
    'kiosk-avatars': (body) => {
        const urls: Record<string, string> = {};
        for (const p of (body.paths as string[]) ?? []) {
            const f = fakeFiles.get(p);
            if (f) urls[p] = URL.createObjectURL(f);
        }
        return { urls };
    },
    // Username sign-in returns tokens the client adopts with setSession().
    'username-login': (body) => {
        const p = e2e ? findByLogin(String(body.username ?? '')) : profileById(DEMO_USER_ID);
        if (!p || (e2e && body.password !== E2E_PASSWORD)) return { error: 'invalid' };
        return { access_token: `demo-access-token:${p.id}`, refresh_token: 'demo-refresh-token' };
    },
    // The invite "email": its link is readable by tests via window.__fakeSupabase.outbox.
    'invite-employee': (body) => {
        const token = `e2e-invite-${Object.keys(readInvites()).length + 1}`;
        const invites = readInvites();
        invites[token] = {
            email: String(body.email),
            first_name: (body.first_name as string) ?? null,
            last_name: (body.last_name as string) ?? null,
            role: String(body.role ?? 'Employee'),
            org_role_id: (body.org_role_id as string) ?? null,
            organization_id: String(body.organization_id),
        };
        try {
            localStorage.setItem(INVITES_KEY, JSON.stringify(invites));
        } catch {
            /* storage off */
        }
        const link = `${String(body.redirect_to ?? '/accept-invite')}?token_hash=${token}&type=invite`;
        fake.outbox.push({ to: String(body.email), kind: 'invite', link });
        // A brand-new organization (demo-org 'empty'): like the real trigger, the invited
        // person has a profile at once, so shifts can be planned before they join.
        if (readStorage(() => localStorage, 'demo-org') === 'empty') {
            const owner = db.profiles.find((p) => p.id === meId());
            const role = db.org_roles.find((r) => r.id === body.org_role_id);
            db.profiles.push({
                ...owner,
                id: uuid(),
                email: String(body.email),
                username: String(body.email).split('@')[0],
                first_name: body.first_name ?? null,
                last_name: body.last_name ?? null,
                role: String(body.role ?? 'Employee'),
                org_role_id: role?.id ?? null,
                manager_id: null,
                avatar_path: null,
                phone: null,
                telegram_username: null,
            });
            persist();
        }
        return { ok: true };
    },
};

// --- Realtime ---------------------------------------------------------------------
function channel(name: string) {
    const ch: any = {
        topic: `realtime:${name}`,
        on: () => ch,
        subscribe: (cb?: (status: string) => void) => {
            setTimeout(() => cb?.('SUBSCRIBED'), 0);
            return ch;
        },
        unsubscribe: () => Promise.resolve('ok'),
        send: () => Promise.resolve('ok'),
        track: () => Promise.resolve('ok'),
        untrack: () => Promise.resolve('ok'),
        presenceState: () => ({}),
    };
    return ch;
}

export const supabase: any = {
    from: (table: string) => new Query(table),
    rpc: (fn: string, args: Row = {}) => {
        record(`rpc.${fn}`, args);
        const impl = rpcs[fn];
        try {
            return Promise.resolve({ data: impl ? impl(args) : null, error: null });
        } catch (e) {
            return Promise.resolve({ data: null, error: { message: e instanceof Error ? e.message : String(e), code: 'P0001' } });
        }
    },
    auth,
    channel,
    removeChannel: () => Promise.resolve('ok'),
    removeAllChannels: () => Promise.resolve([]),
    getChannels: () => [],
    functions: {
        invoke: (fn: string, opts?: { body?: Row }) => {
            record(`functions.${fn}`, opts?.body ?? {});
            const impl = functionsImpl[fn];
            const data = impl ? impl(opts?.body ?? {}) : { ok: true };
            const err = data && typeof data === 'object' && 'error' in (data as Row);
            return Promise.resolve(
                err
                    ? { data: null, error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: new Response(JSON.stringify(data), { status: 400 }) } }
                    : { data, error: null },
            );
        },
    },
    storage: {
        from: () => ({
            upload: (path: string, body: Blob) => {
                fakeFiles.set(path, body);
                return ok({ path });
            },
            download: (path: string) => {
                const f = fakeFiles.get(path);
                return Promise.resolve(f ? { data: f, error: null } : { data: null, error: { message: 'Object not found' } });
            },
            getPublicUrl: () => ({ data: { publicUrl: '' } }),
            remove: (paths: string[] = []) => {
                for (const p of paths) fakeFiles.delete(p);
                return ok([]);
            },
            createSignedUrl: () => ok({ signedUrl: 'about:blank' }),
        }),
    },
};

/** The kiosk's session-less client (see src/shared/api/supabaseClient.ts) — here the same fake. */
export const kioskClient = () => supabase;
