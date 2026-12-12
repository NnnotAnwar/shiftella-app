/**
 * --- APP USAGE LOGIC ---
 * Pure helpers for the anonymous app-open count (`app_open_daily`): one row =
 * one device on one day on one platform. Nothing here knows who the device is.
 */

export const USAGE_PLATFORMS = ['android', 'ios', 'web'] as const;
export type UsagePlatform = (typeof USAGE_PLATFORMS)[number];

export const USAGE_SPANS = [7, 14, 30, 90] as const;
export type UsageSpan = (typeof USAGE_SPANS)[number];

export interface AppOpenRow {
    day: string;
    platform: UsagePlatform;
    app_version: string | null;
    os: string | null;
    country: string | null;
    signed_in: boolean;
    opens: number;
}

export interface UsageDay {
    day: string;
    devices: number;
    opens: number;
    byPlatform: Record<UsagePlatform, number>;
}

export interface UsageCount {
    key: string;
    devices: number;
}

export interface UsageSummary {
    /** Every day of the period, newest first; days without opens have zeros. */
    days: UsageDay[];
    today: UsageDay;
    /** Device-days in the period (a device counts once per day). */
    deviceDays: number;
    opens: number;
    avgPerDay: number;
    /** Share of device-days that were signed in, 0–1. */
    signedInShare: number;
    countries: UsageCount[];
    versions: UsageCount[];
    systems: UsageCount[];
}

const emptyPlatforms = (): Record<UsagePlatform, number> => ({ android: 0, ios: 0, web: 0 });

/** YYYY-MM-DD for a local date. */
export function isoDay(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
}

/** The first day of a `span`-day period ending on `today` (inclusive). */
export function periodStart(today: string, span: number): string {
    const [y, m, d] = today.split('-').map(Number);
    return isoDay(new Date(y, m - 1, d - (span - 1)));
}

/** "iPhone OS 18" / "CPU OS 18" (iPad) → "iOS 18"; "Mac OS X 10" → "macOS". */
export function systemLabel(os: string | null): string | null {
    if (!os) return null;
    const ios = /^(?:iPhone|CPU) OS (\d+)/.exec(os);
    if (ios) return `iOS ${ios[1]}`;
    if (os.startsWith('Mac OS X')) return 'macOS';
    if (os.startsWith('Windows NT')) return 'Windows';
    return os;
}

function countBy(rows: AppOpenRow[], key: (r: AppOpenRow) => string | null): UsageCount[] {
    const m = new Map<string, number>();
    for (const r of rows) {
        const k = key(r) ?? '';
        m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()]
        .map(([k, devices]) => ({ key: k, devices }))
        .sort((a, b) => b.devices - a.devices || a.key.localeCompare(b.key));
}

/** Higher version first: "1.16.0" before "1.9.2"; unknown last. */
function byVersionDesc(a: UsageCount, b: UsageCount): number {
    if (!a.key) return 1;
    if (!b.key) return -1;
    return b.key.localeCompare(a.key, undefined, { numeric: true });
}

export function summarize(rows: AppOpenRow[], today: string, span: number): UsageSummary {
    const from = periodStart(today, span);
    const inPeriod = rows.filter((r) => r.day >= from && r.day <= today);

    const byDay = new Map<string, UsageDay>();
    for (let i = 0; i < span; i++) {
        const day = periodStart(today, i + 1);
        byDay.set(day, { day, devices: 0, opens: 0, byPlatform: emptyPlatforms() });
    }
    for (const r of inPeriod) {
        const d = byDay.get(r.day);
        if (!d) continue;
        d.devices += 1;
        d.opens += r.opens;
        d.byPlatform[r.platform] += 1;
    }
    const days = [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));

    const deviceDays = inPeriod.length;
    const opens = inPeriod.reduce((s, r) => s + r.opens, 0);
    const signedIn = inPeriod.filter((r) => r.signed_in).length;

    return {
        days,
        today: byDay.get(today)!,
        deviceDays,
        opens,
        avgPerDay: span > 0 ? deviceDays / span : 0,
        signedInShare: deviceDays > 0 ? signedIn / deviceDays : 0,
        countries: countBy(inPeriod, (r) => r.country),
        versions: countBy(inPeriod, (r) => (r.platform === 'web' ? null : r.app_version)).filter((c) => c.key).sort(byVersionDesc),
        systems: countBy(inPeriod, (r) => systemLabel(r.os)),
    };
}

/** "Android 3 · Web 1" parts, in a fixed platform order, zeros left out. */
export function platformParts(by: Record<UsagePlatform, number>): { platform: UsagePlatform; devices: number }[] {
    return USAGE_PLATFORMS.filter((p) => by[p] > 0).map((p) => ({ platform: p, devices: by[p] }));
}

/** At least `gapMs` since the last counted open (or none yet). */
export function isNewOpen(lastAt: number | null, now: number, gapMs: number): boolean {
    return lastAt === null || now - lastAt >= gapMs;
}
